// Sunucusuz önizleme: aynı sözleşme, veriler yalnızca bu tarayıcıda. Gerçek platformda kullanılmaz.
import { unzipSync } from 'fflate';
import { ApiError, type Api, type DevGame, type GameDetail, type LedgerRow, type Me } from '../../shared/types.ts';
import { checkEmail, checkFields, checkName, checkStudio, cleanEmail, emailKey, MAX_SHOTS, missing, slugify, START_CREDIT } from '../../shared/rules.ts';

interface User { id: number; name: string; email: string; studio: string | null; balance: number; createdAt: number }
type G = DevGame & { dev: number; studio: string; releasedAt: number };
interface State { n: number; cur: number | null; users: User[]; games: G[]; buys: { u: number; g: number; price: number; at: number }[]; ledger: (LedgerRow & { u: number })[] }

export function demo(): Api {
  const KEY = 'gamepass-onizleme';
  const init = (): State => ({ n: 100, cur: null, users: [], buys: [], ledger: [], games: [] });
  let s: State; try { s = JSON.parse(localStorage.getItem(KEY)!) ?? init(); } catch { s = init(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* kota dolu ya da kapalı: bu ziyaret boyunca bellekte kalır */ } };
  const user = () => { const u = s.users.find(x => x.id === s.cur); if (!u) throw new ApiError('Bunun için giriş yapman gerekiyor.', 401); return u; };
  const me = (u: User): Me => ({ ...u, owned: s.buys.filter(b => b.u === u.id).map(b => b.g) });
  const view = (g: G): GameDetail => ({ ...g, cover: g.cover!, shots: g.shots.map(x => x.url), buildSize: g.build?.size ?? 0, web: !!g.build?.web });
  const mine = (id: number) => { const g = s.games.find(x => x.id === id && x.dev === user().id); if (!g) throw new ApiError('Bu oyun bulunamadı.', 404); return g; };
  const out = (g: G): DevGame => { g.updatedAt = Date.now(); save(); return structuredClone(g); };
  const fail = (f: Record<string, string>, m = 'Bazı alanları düzeltmen gerekiyor.') => { if (Object.values(f).some(Boolean)) throw new ApiError(m, 422, f); };
  const slug = (t: string, id = 0) => { const b = slugify(t); let k = b; for (let i = 2; s.games.some(g => g.slug === k && g.id !== id); i++) k = `${b}-${i}`; return k; };
  const image = async (f: File, on: (p: number) => void) => {
    on(.3); const b = await createImageBitmap(f).catch(() => { throw new ApiError('Bu dosya JPG, PNG ya da WebP değil.', 415); }), k = Math.min(1, 1100 / b.width), c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); on(1); return c.toDataURL('image/jpeg', .8);
  };
  return {
    me: async () => { const u = s.users.find(x => x.id === s.cur); return u ? me(u) : null; },
    register: async i => {
      fail({ name: checkName(i.name), email: checkEmail(i.email), studio: i.studio === undefined ? '' : checkStudio(i.studio) });
      if (s.users.some(u => emailKey(u.email) === emailKey(i.email))) fail({ email: 'Bu adresle zaten bir hesap var. Giriş yapmayı dene.' });
      const u: User = { id: ++s.n, name: i.name.trim(), email: cleanEmail(i.email), studio: i.studio?.trim() ?? null, balance: START_CREDIT, createdAt: Date.now() };
      s.users.push(u); s.cur = u.id; s.ledger.unshift({ id: ++s.n, u: u.id, kind: 'grant', amount: START_CREDIT, title: null, slug: null, at: Date.now() }); save(); return me(u);
    },
    login: async email => { fail({ email: checkEmail(email) }); const u = s.users.find(x => emailKey(x.email) === emailKey(email)); if (!u) throw new ApiError('Bu tarayıcıda bu adresle açılmış bir hesap yok. Önce kayıt ol.', 401); s.cur = u.id; save(); return me(u); },
    logout: async () => { s.cur = null; save(); },
    becomeDeveloper: async st => { fail({ studio: checkStudio(st) }); const u = user(); u.studio = st.trim(); save(); return me(u); },
    games: async () => s.games.filter(g => g.status === 'published').sort((a, b) => b.releasedAt - a.releasedAt).map(view),
    game: async k => { const g = s.games.find(x => x.slug === k && x.cover && (x.status === 'published' || s.buys.some(b => b.g === x.id && b.u === s.cur))); if (!g) throw new ApiError('Bu oyun mağazada yok. Yayından kaldırılmış olabilir.', 404); return view(g); },
    buy: async (id, price) => {
      const u = user(), g = s.games.find(x => x.id === id && x.status === 'published'); if (!g) throw new ApiError('Bu oyun şu anda satışta değil.', 404);
      if (g.dev === u.id) throw new ApiError('Bu senin oyunun, satın alman gerekmiyor.', 409); if (s.buys.some(b => b.u === u.id && b.g === id)) throw new ApiError('Bu oyun zaten kütüphanende.', 409);
      if (g.price !== price) throw new ApiError('Fiyat az önce değişti. Sayfayı yenileyip güncel fiyata bak.', 409); if (u.balance < price) throw new ApiError('Kredin bu oyuna yetmiyor.', 402);
      const at = Date.now(), d = s.users.find(x => x.id === g.dev); u.balance -= price; s.buys.unshift({ u: u.id, g: id, price, at }); g.sales++; g.revenue += price;
      s.ledger.unshift({ id: ++s.n, u: u.id, kind: 'purchase', amount: -price, title: g.title, slug: g.slug, at }); if (d) { d.balance += price; s.ledger.unshift({ id: ++s.n, u: d.id, kind: 'sale', amount: price, title: g.title, slug: g.slug, at }); } save(); return me(u);
    },
    library: async () => { const u = user(); return s.buys.filter(b => b.u === u.id).map(b => ({ ...view(s.games.find(g => g.id === b.g)!), purchasedAt: b.at, paid: b.price })); },
    ledger: async () => { const u = user(); return s.ledger.filter(l => l.u === u.id); },
    playUrl: async () => { throw new ApiError('Bu önizlemede oyunlar çalıştırılamıyor. Yüklenen oyunlar gerçek platformda oynanır.'); },
    downloadUrl: () => null,
    devGames: async () => { const u = user(); return structuredClone(s.games.filter(g => g.dev === u.id).reverse()); }, devGame: async id => structuredClone(mine(id)),
    createGame: async title => { const u = user(); fail(checkFields({ title }), 'Oyununa bir ad ver.'); const g: G = { id: ++s.n, dev: u.id, studio: u.studio!, slug: slug(title), title: title.trim(), short: '', description: '', genres: [], platforms: [], price: 0, version: '1.0', status: 'draft', cover: null, shots: [], build: null, sales: 0, revenue: 0, updatedAt: 0, releasedAt: 0 }; s.games.push(g); return out(g); },
    updateGame: async (id, f) => { const g = mine(id); fail(checkFields(f)); if (g.status === 'published') fail(Object.fromEntries(missing({ ...g, ...f }).map(([k, l]) => [k, `${l} gerekli.`])), 'Yayındaki oyunda bu alanlar boş kalamaz.'); Object.assign(g, f); if (g.build?.web && !g.platforms.includes('web')) g.platforms.unshift('web'); if (f.title && !g.releasedAt) g.slug = slug(f.title, id); return out(g); },
    uploadCover: async (id, f, on) => { const g = mine(id); g.cover = await image(f, on); return out(g); },
    addShot: async (id, f, on) => { const g = mine(id); if (g.shots.length >= MAX_SHOTS) throw new ApiError(`En fazla ${MAX_SHOTS} ekran görüntüsü ekleyebilirsin.`); g.shots.push({ id: ++s.n, url: await image(f, on) }); return out(g); },
    removeShot: async (id, k) => { const g = mine(id); if (g.status === 'published' && g.shots.length < 2) throw new ApiError('Yayındaki oyunda en az bir ekran görüntüsü kalmalı. Önce yenisini ekle.'); g.shots = g.shots.filter(x => x.id !== k); return out(g); },
    uploadBuild: async (id, f, on) => {
      const g = mine(id); on(.4); let names: string[] = []; try { unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: e => { names.push(e.name); return false; } }); } catch { names = []; }
      if (!names.length) throw new ApiError('Bu dosya açılabilen bir .zip değil. Oyununu zip olarak paketleyip yeniden yükle.', 415); on(1);
      const web = names.some(n => /^([^/]+\/)?index\.html$/.test(n)); g.build = { name: f.name, size: f.size, web }; g.platforms = [...(web ? ['web' as const] : []), ...g.platforms.filter(p => p !== 'web')]; if (!g.platforms.length) g.platforms = ['windows']; return out(g);
    },
    setPublished: async (id, on) => { const g = mine(id); if (on) fail(Object.fromEntries(missing(g).map(([k, l]) => [k, `${l} gerekli.`])), 'Yayından önce eksikleri tamamla.'); g.status = on ? 'published' : 'draft'; g.releasedAt ||= Date.now(); return out(g); },
    deleteGame: async id => { const g = mine(id); if (g.sales) throw new ApiError('Satılmış bir oyun silinemez, çünkü alanların kütüphanesinde. Yayından kaldırabilirsin.', 409); s.games = s.games.filter(x => x !== g); save(); },
  };
}
