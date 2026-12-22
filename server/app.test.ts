import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { createApp } from './app.ts';
import { parsePrice, slugify } from '../shared/rules.ts';

const dir = mkdtempSync(join(tmpdir(), 'gamepass-')), { app, db } = createApp({ dataDir: dir, maxBuild: 200_000 });
after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const raw = body instanceof Uint8Array;
    const r = await app.request(`http://localhost${path}`, { method, headers: { ...(cookie && { cookie }), ...(body !== undefined && !raw && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]!;
    const data: any = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer();
    return { status: r.status, data, headers: r.headers };
  };
}
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0]);
const webZip = zipSync({ 'oyun/index.html': strToU8('<h1>selam</h1>'), 'oyun/a.js': strToU8('1') });
const join1 = async (c: ReturnType<typeof client>, email: string, studio?: string) => (await c('POST', '/api/register', { name: 'Deniz', email, password: 'cok-gizli-1', studio })).data;
async function release(c: ReturnType<typeof client>, title: string, price: number) {
  const g = (await c('POST', '/api/dev/games', { title })).data, p = `/api/dev/games/${g.id}`;
  await c('PATCH', p, { short: 'Kısa', description: 'Uzun', genres: ['Macera'], price });
  await c('PUT', `${p}/cover`, png); await c('POST', `${p}/shots`, png); await c('PUT', `${p}/build?name=o.zip`, webZip);
  assert.equal((await c('POST', `${p}/publish`, { on: true })).status, 200); return g.id as number;
}

test('kayıt: $1.000 kredi verir, yalnızca Gmail kabul eder, aynı kutuya ikinci hesap açmaz', async () => {
  const c = client(), m = await join1(c, 'Ayse.K@gmail.com');
  assert.equal(m.balance, 100_000); assert.equal((await c('GET', '/api/ledger')).data[0].kind, 'grant');
  assert.ok((await client()('POST', '/api/register', { name: 'A B', email: 'a@hotmail.com', password: '12345678' })).data.fields.email);
  assert.equal((await client()('POST', '/api/register', { name: 'Ayşe', email: 'aysek+2@gmail.com', password: '12345678' })).status, 409);
  assert.equal((await client()('POST', '/api/login', { email: 'aysek@gmail.com', password: 'yanlis-sifre' })).status, 401);
  assert.equal((await client()('POST', '/api/login', { email: 'aysek@gmail.com', password: 'cok-gizli-1' })).status, 200);
});

test('satın alma: kredi alıcıdan düşer, geliştiriciye geçer, ikinci kez alınamaz', async () => {
  const d = client(), b = client(); await join1(d, 'dev1@gmail.com', 'Kutu Oyun'); const id = await release(d, 'Çığ Düşüşü', 2550); await join1(b, 'alici1@gmail.com');
  assert.equal((await b('GET', `/api/games/${id}/download`)).status, 403); assert.equal((await b('GET', `/api/games/${id}/play`)).status, 403);
  assert.equal((await b('POST', `/api/games/${id}/buy`, { price: 1 })).status, 409, 'eski fiyat reddedilir');
  assert.equal((await b('POST', `/api/games/${id}/buy`, { price: 2550 })).data.balance, 97_450);
  assert.equal((await b('POST', `/api/games/${id}/buy`, { price: 2550 })).status, 409);
  assert.equal((await d('GET', '/api/me')).data.balance, 102_550); assert.equal((await d('POST', `/api/games/${id}/buy`, { price: 2550 })).status, 409);
  const dl = await b('GET', `/api/games/${id}/download`); assert.equal(dl.data.byteLength, webZip.length); assert.match(dl.headers.get('content-disposition')!, /cig-dususu-1\.0\.zip/);
  assert.equal((await d('DELETE', `/api/dev/games/${id}`)).status, 409, 'satılmış oyun silinemez');
  await d('POST', `/api/dev/games/${id}/publish`, { on: false });
  assert.equal((await b('GET', '/api/library')).data.length, 1, 'yayından kalksa da kütüphanede kalır'); assert.equal((await client()('GET', '/api/games/cig-dususu')).status, 404);
});

test('eşzamanlı satın alma krediyi iki kez düşmez, yetersiz kredi reddedilir', async () => {
  const d = client(), b = client(); await join1(d, 'dev2@gmail.com', 'Pahalı'); const x = await release(d, 'Bir', 60_000), y = await release(d, 'İki', 60_000); await join1(b, 'alici2@gmail.com');
  const r = await Promise.all([1, 2, 3].map(() => b('POST', `/api/games/${x}/buy`, { price: 60_000 }))); assert.deepEqual(r.map(q => q.status).sort(), [200, 409, 409]);
  assert.equal((await b('POST', `/api/games/${y}/buy`, { price: 60_000 })).status, 402); assert.equal((await b('GET', '/api/me')).data.balance, 40_000);
});

test('oynama adresi yalıtılmıştır ve imzası bozulunca açılmaz', async () => {
  const d = client(); await join1(d, 'dev3@gmail.com', 'Web'); const id = await release(d, 'Ağ', 0), { url } = (await d('GET', `/api/games/${id}/play`)).data;
  const r = await client()('GET', url); assert.equal(Buffer.from(r.data).toString(), '<h1>selam</h1>'); assert.match(r.headers.get('content-security-policy')!, /^sandbox allow-scripts/); assert.ok(!r.headers.get('content-security-policy')!.includes('allow-same-origin'));
  assert.equal((await client()('GET', url.replace(/index\.html$/, 'a.js'))).status, 200); assert.equal((await client()('GET', url.replace('/play/', '/play/9'))).status, 403); assert.equal((await client()('GET', url.replace('index.html', '..%2f..%2fgamepass.db'))).status, 404);
});

test('geliştirici: başkasının oyununa dokunamaz, eksik oyun yayınlanamaz, dosyalar denetlenir', async () => {
  const a = client(), b = client(), p0 = client(); await join1(a, 'dev4@gmail.com', 'Birinci'); await join1(b, 'dev5@gmail.com', 'İkinci'); await join1(p0, 'oyuncu@gmail.com');
  assert.equal((await p0('POST', '/api/dev/games', { title: 'X' })).status, 403); assert.equal((await p0('POST', '/api/developer', { studio: 'ikinci' })).status, 409); assert.equal((await p0('POST', '/api/developer', { studio: 'Üçüncü' })).data.studio, 'Üçüncü');
  const id = (await a('POST', '/api/dev/games', { title: 'Taslak' })).data.id, p = `/api/dev/games/${id}`;
  assert.equal((await b('PATCH', p, { title: 'Çaldım' })).status, 404); assert.ok((await a('POST', `${p}/publish`, { on: true })).data.fields.cover);
  assert.equal((await a('PUT', `${p}/cover`, strToU8('<svg onload=alert(1)>'))).status, 415); assert.equal((await a('PUT', `${p}/build?name=x.zip`, strToU8('zip degil'))).status, 415);
  assert.equal((await a('PUT', `${p}/build?name=x.zip`, new Uint8Array(300_000))).status, 413); assert.equal((await a('PATCH', p, { price: -5 })).status, 422); assert.equal((await a('PATCH', p, { price: 100_001 })).status, 422);
  assert.equal((await client()('GET', '/api/games/taslak')).status, 404); assert.equal((await a('POST', '/api/logout', {}, { origin: 'https://kotu.example' })).status, 403);
});

test('yeni kurulumda mağaza boştur; yardımcılar doğru çalışır', async () => {
  const d = mkdtempSync(join(tmpdir(), 'gamepass-')), x = createApp({ dataDir: d }); assert.deepEqual(await (await x.app.request('/api/games')).json(), []); assert.equal(x.db.prepare('SELECT count(*) n FROM users').get()!.n, 0); x.db.close(); rmSync(d, { recursive: true, force: true });
  assert.equal(slugify('Işık ve ĞÜŞ!'), 'isik-ve-gus'); assert.deepEqual(['12,99', '12.99', '$1.000', '5', '1,999', 'abc', ''].map(parsePrice), [1299, 1299, 100_000, 500, null, null, null]);
});
