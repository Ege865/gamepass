import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { promisify } from 'node:util';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ApiError, type DevGame, type GameDetail, type GameFields, type GameSummary, type Me } from '../shared/types.ts';
import { checkEmail, checkFields, checkRegister, checkStudio, cleanEmail, emailKey, IMAGE_MAX, MAX_SHOTS, missing, slugify, START_CREDIT } from '../shared/rules.ts';
import { openDb, tx } from './db.ts';
import { inspectBuild, mimeOf, openZip, readEntry, receive, saveImage, type Zip } from './files.ts';

type Row = Record<string, any>;
const hash = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const WEEK = 7 * 864e5, SESSION = 30 * 864e5;

export function createApp(opts: { dataDir: string; maxBuild?: number }) {
  const dir = opts.dataDir, maxBuild = opts.maxBuild ?? 1024 ** 3, db = openDb(dir);
  const one = (q: string, ...a: any[]) => db.prepare(q).get(...a) as Row | undefined, all = (q: string, ...a: any[]) => db.prepare(q).all(...a) as Row[], run = (q: string, ...a: any[]) => db.prepare(q).run(...a);
  const keyFile = join(dir, 'secret.key'); if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32), { mode: 0o600 });
  const secret = readFileSync(keyFile), sha = (t: string) => createHash('sha256').update(t).digest('hex');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());

  // ---- görünümler
  const media = (f: string) => `/media/${f}`;
  const GAME = `SELECT g.*, u.studio, (SELECT count(*) FROM purchases p WHERE p.game_id = g.id) sales FROM games g JOIN users u ON u.id = g.dev_id`;
  const shotsOf = (id: number) => all('SELECT id, file FROM shots WHERE game_id = ? ORDER BY id', id);
  const summary = (g: Row): GameSummary => ({ id: g.id, slug: g.slug, title: g.title, short: g.short, price: g.price, genres: JSON.parse(g.genres), platforms: JSON.parse(g.platforms), cover: media(g.cover), shots: shotsOf(g.id).map(s => media(s.file)), studio: g.studio, sales: g.sales, releasedAt: g.released_at });
  const detail = (g: Row): GameDetail => ({ ...summary(g), description: g.description, version: g.version, buildSize: g.build_size, web: g.web_root !== null, updatedAt: g.updated_at });
  const me = (id: number): Me => { const u = one('SELECT * FROM users WHERE id = ?', id)!; return { id, name: u.name, email: u.email, balance: u.balance, studio: u.studio, createdAt: u.created_at, owned: all('SELECT game_id FROM purchases WHERE user_id = ?', id).map(r => r.game_id) }; };
  const devView = (g: Row): DevGame => ({
    id: g.id, slug: g.slug, title: g.title, short: g.short, description: g.description, genres: JSON.parse(g.genres), platforms: JSON.parse(g.platforms), price: g.price, version: g.version, status: g.status,
    cover: g.cover && media(g.cover), shots: shotsOf(g.id).map(s => ({ id: s.id, url: media(s.file) })), build: g.build ? { name: g.build_name, size: g.build_size, web: g.web_root !== null } : null,
    sales: g.sales, revenue: one('SELECT coalesce(sum(price), 0) t FROM purchases WHERE game_id = ?', g.id)!.t, updatedAt: g.updated_at,
  });

  // ---- oturum
  const uid = (c: Context) => { const t = getCookie(c, 'oturum'); return t ? one('SELECT user_id FROM sessions WHERE token = ? AND expires > ?', sha(t), Date.now())?.user_id as number | undefined : undefined; };
  const need = (c: Context) => { const id = uid(c); if (!id) throw new ApiError('Bunun için giriş yapman gerekiyor.', 401); return id; };
  const login = (c: Context, id: number) => {
    const t = randomBytes(32).toString('base64url'); run('INSERT INTO sessions VALUES (?, ?, ?)', sha(t), id, Date.now() + SESSION);
    setCookie(c, 'oturum', t, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION / 1000, secure: (c.req.header('x-forwarded-proto') ?? new URL(c.req.url).protocol).startsWith('https') });
  };
  const mine = (c: Context) => { const g = one(`${GAME} WHERE g.id = ? AND g.dev_id = ?`, Number(c.req.param('id')), need(c)); if (!g) throw new ApiError('Bu oyun bulunamadı.', 404); return g; };
  const access = (c: Context) => {
    const u = need(c), g = one(`${GAME} WHERE g.id = ?`, Number(c.req.param('id')));
    if (!g?.build) throw new ApiError('Bu oyun bulunamadı.', 404);
    if (g.dev_id !== u && !one('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?', u, g.id)) throw new ApiError('Bu oyun kütüphanende yok.', 403);
    return { u, g };
  };
  const tries = new Map<string, number[]>();
  const throttle = (k: string) => { const now = Date.now(), a = (tries.get(k) ?? []).filter(t => now - t < 6e5); if (a.length >= 10) throw new ApiError('Çok fazla deneme yapıldı. 10 dakika sonra yeniden dene.', 429); a.push(now); if (tries.size > 5000) tries.clear(); tries.set(k, a); };

  const app = new Hono();
  app.onError((e, c) => {
    if (e instanceof ApiError) return c.json({ error: e.message, fields: e.fields }, e.status as ContentfulStatusCode);
    console.error(e); return c.json({ error: 'Sunucuda bir sorun oldu. Birazdan yeniden dene.' }, 500);
  });
  app.use(async (c, next) => { await next(); c.header('X-Content-Type-Options', 'nosniff'); c.header('Referrer-Policy', 'same-origin'); if (!c.res.headers.has('Content-Security-Policy')) c.header('Content-Security-Policy', "frame-ancestors 'self'"); });
  app.use('/api/*', async (c, next) => {
    const o = c.req.header('origin');
    if (c.req.method !== 'GET' && o && (o === 'null' || new URL(o).host !== c.req.header('host'))) throw new ApiError('İstek reddedildi.', 403);
    c.header('Cache-Control', 'no-store'); await next();
  });
  const json = async (c: Context): Promise<Row> => { const b = await c.req.json().catch(() => null); if (!b || typeof b !== 'object') throw new ApiError('Geçersiz istek.'); return b; };
  const str = (v: unknown) => (typeof v === 'string' ? v : '');

  // ---- hesap
  app.get('/api/me', c => { const id = uid(c); return c.json(id ? me(id) : null); });
  app.post('/api/register', async c => {
    const b = await json(c), i = { name: str(b.name), email: str(b.email), password: str(b.password), studio: b.studio === undefined ? undefined : str(b.studio) };
    const f = checkRegister(i); if (Object.keys(f).length) throw new ApiError('Bazı alanları düzeltmen gerekiyor.', 422, f);
    const salt = randomBytes(16), pass = `${salt.toString('hex')}:${(await hash(i.password, salt, 64)).toString('hex')}`;
    const id = tx(db, () => {
      if (one('SELECT 1 FROM users WHERE email_key = ?', emailKey(i.email))) throw new ApiError('Bu Gmail adresiyle zaten bir hesap var.', 409, { email: 'Bu adresle zaten bir hesap var. Giriş yapmayı dene.' });
      const studio = i.studio?.trim() ?? null; if (studio) freeStudio(studio);
      const n = Number(run('INSERT INTO users (name, email, email_key, pass, balance, studio, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', i.name.trim(), cleanEmail(i.email), emailKey(i.email), pass, START_CREDIT, studio, Date.now()).lastInsertRowid);
      run("INSERT INTO ledger (user_id, kind, amount, at) VALUES (?, 'grant', ?, ?)", n, START_CREDIT, Date.now()); return n;
    });
    login(c, id); return c.json(me(id), 201);
  });
  const freeStudio = (s: string) => { const k = s.toLocaleLowerCase('tr-TR'); if (all('SELECT studio FROM users WHERE studio IS NOT NULL').some(r => r.studio.toLocaleLowerCase('tr-TR') === k)) throw new ApiError('Bu stüdyo adı alınmış.', 409, { studio: 'Bu ad alınmış. Başka bir ad dene.' }); };
  app.post('/api/login', async c => {
    const b = await json(c), k = emailKey(str(b.email)); if (checkEmail(str(b.email))) throw new ApiError('Kayıt olduğun Gmail adresini yaz.', 422, { email: checkEmail(str(b.email)) });
    throttle(k); const u = one('SELECT id, pass FROM users WHERE email_key = ?', k), [s, h] = (u?.pass ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const got = await hash(str(b.password).slice(0, 200), Buffer.from(s, 'hex'), 64), want = Buffer.from(h ?? '', 'hex');
    if (!u || want.length !== 64 || !timingSafeEqual(got, want)) throw new ApiError('Gmail adresi ya da şifre eşleşmedi.', 401);
    tries.delete(k); login(c, u.id); return c.json(me(u.id));
  });
  app.post('/api/logout', c => { const t = getCookie(c, 'oturum'); if (t) run('DELETE FROM sessions WHERE token = ?', sha(t)); deleteCookie(c, 'oturum', { path: '/' }); return c.json(null); });
  app.post('/api/developer', async c => {
    const id = need(c), studio = str((await json(c)).studio).trim(), e = checkStudio(studio); if (e) throw new ApiError(e, 422, { studio: e });
    tx(db, () => { if (one('SELECT studio FROM users WHERE id = ?', id)!.studio) throw new ApiError('Geliştirici hesabın zaten açık.', 409); freeStudio(studio); run('UPDATE users SET studio = ? WHERE id = ?', studio, id); });
    return c.json(me(id));
  });

  // ---- mağaza
  app.get('/api/games', c => c.json(all(`${GAME} WHERE g.status = 'published' ORDER BY g.released_at DESC`).map(summary)));
  app.get('/api/games/:slug', c => {
    const g = one(`${GAME} WHERE g.slug = ?`, c.req.param('slug')), u = uid(c);
    const ok = g && (g.status === 'published' || (g.build && u && (g.dev_id === u || one('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?', u, g.id))) && g.cover);
    if (!ok) throw new ApiError('Bu oyun mağazada yok. Yayından kaldırılmış olabilir.', 404); return c.json(detail(g));
  });
  app.post('/api/games/:id/buy', async c => {
    const u = need(c), id = Number(c.req.param('id')), seen = (await json(c)).price;
    tx(db, () => {
      const g = one("SELECT * FROM games WHERE id = ? AND status = 'published'", id); if (!g) throw new ApiError('Bu oyun şu anda satışta değil.', 404);
      if (g.dev_id === u) throw new ApiError('Bu senin oyunun, satın alman gerekmiyor.', 409);
      if (one('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?', u, id)) throw new ApiError('Bu oyun zaten kütüphanende.', 409);
      if (g.price !== seen) throw new ApiError('Fiyat az önce değişti. Sayfayı yenileyip güncel fiyata bak.', 409);
      if (one('SELECT balance FROM users WHERE id = ?', u)!.balance < g.price) throw new ApiError('Kredin bu oyuna yetmiyor.', 402);
      const at = Date.now(); run('INSERT INTO purchases VALUES (?, ?, ?, ?)', u, id, g.price, at);
      run('UPDATE users SET balance = balance - ? WHERE id = ?', g.price, u); run('UPDATE users SET balance = balance + ? WHERE id = ?', g.price, g.dev_id);
      run("INSERT INTO ledger (user_id, kind, amount, game_id, at) VALUES (?, 'purchase', ?, ?, ?)", u, -g.price, id, at); run("INSERT INTO ledger (user_id, kind, amount, game_id, at) VALUES (?, 'sale', ?, ?, ?)", g.dev_id, g.price, id, at);
    });
    return c.json(me(u));
  });
  app.get('/api/library', c => { const u = need(c); return c.json(all(`SELECT g.*, b.at purchased_at, b.price paid FROM purchases b JOIN (${GAME}) g ON g.id = b.game_id WHERE b.user_id = ? ORDER BY b.at DESC`, u).map(g => ({ ...detail(g), purchasedAt: g.purchased_at, paid: g.paid }))); });
  app.get('/api/ledger', c => c.json(all('SELECT l.*, g.title, g.slug FROM ledger l LEFT JOIN games g ON g.id = l.game_id WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 200', need(c)).map(l => ({ id: l.id, kind: l.kind, amount: l.amount, title: l.title, slug: l.slug, at: l.at }))));

  // ---- oynama ve indirme
  const sign = (p: string) => createHmac('sha256', secret).update(p).digest('base64url');
  app.get('/api/games/:id/play', c => {
    const { u, g } = access(c); if (g.web_root === null) throw new ApiError('Bu oyunun tarayıcı sürümü yok. Dosyayı indirip oynayabilirsin.', 409);
    const p = `${g.id}-${u}-${(Date.now() + WEEK / 7).toString(36)}`; return c.json({ url: `/play/${p}.${sign(p)}/index.html` });
  });
  app.get('/api/games/:id/download', c => {
    const { g } = access(c), path = join(dir, 'builds', g.build), name = `${g.slug}-${g.version}.zip`.replace(/[^\w.-]/g, '_');
    return c.body(Readable.toWeb(createReadStream(path)) as ReadableStream, 200, { 'Content-Type': 'application/zip', 'Content-Length': String(statSync(path).size), 'Content-Disposition': `attachment; filename="${name}"` });
  });
  const zips = new Map<string, Promise<Zip>>();
  const zipOf = (f: string) => { let z = zips.get(f); if (!z) { z = openZip(join(dir, 'builds', f)); z.catch(() => zips.delete(f)); zips.set(f, z); if (zips.size > 40) { const [k, v] = zips.entries().next().value!; zips.delete(k); void v.then(o => o.file.close(), () => {}); } } return z; };
  const dropZip = async (f: string) => { const z = zips.get(f); zips.delete(f); await z?.then(o => o.file.close(), () => {}); await rm(join(dir, 'builds', f), { force: true }); };
  app.get('/play/:token/*', async c => {
    const token = c.req.param('token'), [p = '', s = ''] = token.split('.'), w = Buffer.from(sign(p)), got = Buffer.from(s), [gid, , exp] = p.split('-');
    if (w.length !== got.length || !timingSafeEqual(w, got) || parseInt(exp ?? '0', 36) < Date.now()) return c.text('Oturumun süresi doldu. Kütüphaneden yeniden başlat.', 403);
    const g = one('SELECT build, web_root FROM games WHERE id = ?', Number(gid)); if (!g?.build || g.web_root === null) return c.text('Bulunamadı', 404);
    const z = await zipOf(g.build), name = g.web_root + decodeURIComponent(new URL(c.req.url).pathname.slice(`/play/${token}/`.length)), e = z.entries.get(name); if (!e) return c.text('Bulunamadı', 404);
    const m = mimeOf(name);
    // Geliştirici kodu platformun kökeninde çalışmasın: opak köken, çerez ve depolama erişimi yok.
    const h: Record<string, string> = { 'Content-Type': m.type, 'Content-Security-Policy': "sandbox allow-scripts allow-pointer-lock; frame-ancestors 'self'", 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'private, max-age=3600' }; if (m.encoding) h['Content-Encoding'] = m.encoding;
    return c.body(Readable.toWeb(await readEntry(z, e)) as ReadableStream, 200, h);
  });
  app.get('/media/:file', c => {
    const f = c.req.param('file'), p = join(dir, 'media', f); if (!/^[0-9a-f]{24}\.(jpg|png|webp)$/.test(f) || !existsSync(p)) return c.text('Bulunamadı', 404);
    return c.body(Readable.toWeb(createReadStream(p)) as ReadableStream, 200, { 'Content-Type': mimeOf(f).type, 'Content-Length': String(statSync(p).size), 'Cache-Control': 'public, max-age=31536000, immutable' });
  });

  // ---- geliştirici
  const fresh = (id: number) => devView(one(`${GAME} WHERE g.id = ?`, id)!);
  const slugFor = (t: string, id = 0) => { const s = slugify(t); for (let i = 1; ; i++) { const k = i === 1 ? s : `${s}-${i}`; if (!one('SELECT 1 FROM games WHERE slug = ? AND id <> ?', k, id)) return k; } };
  app.get('/api/dev/games', c => c.json(all(`${GAME} WHERE g.dev_id = ? ORDER BY g.id DESC`, need(c)).map(devView)));
  app.get('/api/dev/games/:id', c => c.json(devView(mine(c))));
  app.post('/api/dev/games', async c => {
    const u = need(c); if (!one('SELECT studio FROM users WHERE id = ?', u)!.studio) throw new ApiError('Önce geliştirici hesabı açman gerekiyor.', 403);
    const title = str((await json(c)).title).trim(), f = checkFields({ title }); if (Object.keys(f).length) throw new ApiError('Oyununa bir ad ver.', 422, f);
    return c.json(fresh(Number(run('INSERT INTO games (slug, dev_id, title, updated_at) VALUES (?, ?, ?, ?)', slugFor(title), u, title, Date.now()).lastInsertRowid)), 201);
  });
  app.patch('/api/dev/games/:id', async c => {
    const g = mine(c), b = await json(c), f: GameFields = {};
    for (const k of ['title', 'short', 'description', 'version'] as const) if (b[k] !== undefined) f[k] = str(b[k]).trim();
    for (const k of ['genres', 'platforms'] as const) if (b[k] !== undefined) f[k] = (Array.isArray(b[k]) ? [...new Set(b[k])] : []) as never;
    if (b.price !== undefined) f.price = b.price;
    const err = checkFields(f); if (Object.keys(err).length) throw new ApiError('Bazı alanları düzeltmen gerekiyor.', 422, err);
    if (f.platforms) { f.platforms = f.platforms.filter(p => p !== 'web'); if (g.web_root !== null) f.platforms.unshift('web'); }
    if (g.status === 'published') { const m = missing({ ...devView(g), ...f }); if (m.length) throw new ApiError('Yayındaki oyunda bu alanlar boş kalamaz.', 422, Object.fromEntries(m.map(([k, l]) => [k, `${l} gerekli.`]))); }
    for (const [k, v] of Object.entries(f)) run(`UPDATE games SET ${k} = ? WHERE id = ?`, Array.isArray(v) ? JSON.stringify(v) : (v as string | number), g.id);
    if (f.title && !g.released_at) run('UPDATE games SET slug = ? WHERE id = ?', slugFor(f.title, g.id), g.id);
    run('UPDATE games SET updated_at = ? WHERE id = ?', Date.now(), g.id); return c.json(fresh(g.id));
  });
  app.put('/api/dev/games/:id/cover', async c => {
    const g = mine(c), { tmp } = await receive(dir, c.req.raw.body, IMAGE_MAX), n = await saveImage(dir, tmp); run('UPDATE games SET cover = ?, updated_at = ? WHERE id = ?', n, Date.now(), g.id);
    if (g.cover) await rm(join(dir, 'media', g.cover), { force: true }); return c.json(fresh(g.id));
  });
  app.post('/api/dev/games/:id/shots', async c => {
    const g = mine(c), full = () => { if (shotsOf(g.id).length >= MAX_SHOTS) throw new ApiError(`En fazla ${MAX_SHOTS} ekran görüntüsü ekleyebilirsin.`, 409); }; full();
    const { tmp } = await receive(dir, c.req.raw.body, IMAGE_MAX), n = await saveImage(dir, tmp); try { full(); } catch (e) { await rm(join(dir, 'media', n), { force: true }); throw e; }
    run('INSERT INTO shots (game_id, file) VALUES (?, ?)', g.id, n); return c.json(fresh(g.id));
  });
  app.delete('/api/dev/games/:id/shots/:shot', async c => {
    const g = mine(c), s = shotsOf(g.id); if (g.status === 'published' && s.length < 2) throw new ApiError('Yayındaki oyunda en az bir ekran görüntüsü kalmalı. Önce yenisini ekle.', 409);
    const x = s.find(q => q.id === Number(c.req.param('shot'))); if (x) { run('DELETE FROM shots WHERE id = ?', x.id); await rm(join(dir, 'media', x.file), { force: true }); } return c.json(fresh(g.id));
  });
  app.put('/api/dev/games/:id/build', async c => {
    const g = mine(c), { tmp, size } = await receive(dir, c.req.raw.body, maxBuild); let web: string | null;
    try { web = await inspectBuild(tmp); } catch (e) { await rm(tmp, { force: true }); throw e; }
    const n = `${randomBytes(12).toString('hex')}.zip`; await rename(tmp, join(dir, 'builds', n));
    const pl = (fresh(g.id).platforms as string[]).filter(p => p !== 'web'); if (web !== null) pl.unshift('web');
    if (!pl.length) pl.push('windows');
    run('UPDATE games SET build = ?, build_name = ?, build_size = ?, web_root = ?, platforms = ?, updated_at = ? WHERE id = ?', n, (c.req.query('name') || 'oyun.zip').slice(0, 200), size, web, JSON.stringify(pl), Date.now(), g.id);
    if (g.build) await dropZip(g.build); return c.json(fresh(g.id));
  });
  app.post('/api/dev/games/:id/publish', async c => {
    const g = mine(c), on = !!(await json(c)).on;
    if (on) { const m = missing(devView(g)); if (m.length) throw new ApiError('Yayından önce eksikleri tamamla.', 422, Object.fromEntries(m.map(([k, l]) => [k, `${l} gerekli.`]))); }
    run('UPDATE games SET status = ?, released_at = coalesce(released_at, ?), updated_at = ? WHERE id = ?', on ? 'published' : 'draft', on ? Date.now() : null, Date.now(), g.id); return c.json(fresh(g.id));
  });
  app.delete('/api/dev/games/:id', async c => {
    const g = mine(c); if (g.sales) throw new ApiError('Satılmış bir oyun silinemez, çünkü alanların kütüphanesinde. Yayından kaldırabilirsin.', 409);
    const files = shotsOf(g.id).map(s => s.file); if (g.cover) files.push(g.cover); run('DELETE FROM games WHERE id = ?', g.id); for (const f of files) await rm(join(dir, 'media', f), { force: true }); if (g.build) await dropZip(g.build); return c.json(null);
  });
  app.all('/api/*', () => { throw new ApiError('Böyle bir adres yok.', 404); });
  return { app, db };
}
