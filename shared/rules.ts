import type { DevGame, FieldErrors, GameFields, Platform, RegisterInput } from './types.ts';

export const BRAND = 'GamePass';
export const START_CREDIT = 1000_00;
export const MAX_PRICE = 1000_00;
export const MAX_SHOTS = 10;
export const IMAGE_MAX = 8 * 1024 * 1024;
export const GENRES = ['Aksiyon', 'Macera', 'Bulmaca', 'Strateji', 'Simülasyon', 'Rol yapma', 'Yarış', 'Platform', 'Korku', 'Arcade', 'Rahatlatıcı', 'Müzik'];
export const PLATFORMS: [Platform, string][] = [['web', 'Tarayıcı'], ['windows', 'Windows'], ['macos', 'macOS'], ['linux', 'Linux']];

export const cleanEmail = (e: string) => e.trim().toLocaleLowerCase('en-US');
/** Gmail noktaları ve +etiketi yok sayar. Aynı kutuyla ikinci hesap (ve ikinci $1.000) açılmasın. */
export const emailKey = (e: string) => { const [u = '', d = ''] = cleanEmail(e).split('@'); return `${u.split('+')[0]!.replaceAll('.', '')}@${d}`; };

export function checkName(v: string) { const n = v.trim(); return n.length < 2 ? 'Adını yaz (en az 2 harf).' : n.length > 60 ? 'Ad en fazla 60 karakter olabilir.' : ''; }
export function checkEmail(v: string) {
  const e = cleanEmail(v);
  if (!e) return 'Gmail adresini yaz.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Adres eksik görünüyor. Örnek: adin@gmail.com';
  if (!e.endsWith('@gmail.com')) return 'Yalnızca @gmail.com adresleriyle kayıt olunabiliyor.';
  return /^[a-z0-9](?:[a-z0-9.]*[a-z0-9])?(?:\+[a-z0-9._-]*)?@gmail\.com$/.test(e) ? '' : 'Bu Gmail adresi geçerli görünmüyor.';
}
export function checkPassword(v: string) { return v.length < 8 ? 'Şifre en az 8 karakter olmalı.' : v.length > 200 ? 'Şifre çok uzun.' : ''; }
export function checkStudio(v: string) { const n = v.trim(); return n.length < 2 ? 'Oyunlarında görünecek adı yaz.' : n.length > 60 ? 'Stüdyo adı en fazla 60 karakter olabilir.' : ''; }

const drop = (o: FieldErrors) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
export const checkRegister = (i: RegisterInput) => drop({ name: checkName(i.name), email: checkEmail(i.email), password: checkPassword(i.password), studio: i.studio === undefined ? '' : checkStudio(i.studio) });

export function checkFields(f: GameFields): FieldErrors {
  return drop({
    title: f.title !== undefined && (!f.title.trim() || f.title.trim().length > 80) ? 'Oyun adı 1 ile 80 karakter arasında olmalı.' : '',
    short: (f.short?.length ?? 0) > 200 ? 'Kısa açıklama en fazla 200 karakter olabilir.' : '',
    description: (f.description?.length ?? 0) > 8000 ? 'Açıklama en fazla 8.000 karakter olabilir.' : '',
    genres: f.genres && (f.genres.length > 4 || f.genres.some(g => !GENRES.includes(g))) ? 'En fazla 4 tür seçebilirsin.' : '',
    platforms: f.platforms?.some(p => !PLATFORMS.some(([k]) => k === p)) ? 'Bilinmeyen platform.' : '',
    price: f.price !== undefined && (!Number.isInteger(f.price) || f.price < 0 || f.price > MAX_PRICE) ? 'Fiyat $0 ile $1.000 arasında olmalı.' : '',
    version: (f.version?.length ?? 0) > 20 ? 'Sürüm en fazla 20 karakter olabilir.' : '',
  });
}

/** Yayına çıkmadan önce tamamlanması gerekenler. */
export function missing(g: Pick<DevGame, 'title' | 'short' | 'description' | 'genres' | 'platforms' | 'cover' | 'shots' | 'build'>): [string, string][] {
  const m: [string, string][] = [];
  if (!g.title.trim()) m.push(['title', 'Oyun adı']);
  if (!g.short.trim()) m.push(['short', 'Kısa açıklama']);
  if (!g.description.trim()) m.push(['description', 'Oyun açıklaması']);
  if (!g.genres.length) m.push(['genres', 'En az bir tür']);
  if (!g.cover) m.push(['cover', 'Kapak görseli']);
  if (!g.shots.length) m.push(['shots', 'En az bir ekran görüntüsü']);
  if (!g.build) m.push(['build', 'Oyun dosyası']);
  else if (!g.platforms.length) m.push(['platforms', 'En az bir platform']);
  return m;
}

export function slugify(t: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  return t.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => map[c]!).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'oyun';
}

const usd = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (c: number) => `${c < 0 ? '-' : ''}$${usd.format(Math.abs(c) / 100)}`;
export const priceLabel = (c: number) => (c === 0 ? 'Ücretsiz' : money(c));
/** "12,99", "12.99", "$1.000" → cent. Anlaşılmazsa null. */
export function parsePrice(s: string): number | null {
  let v = s.trim().replace(/[$\s]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(v)) v = v.replaceAll('.', '');
  v = v.replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(v) ? Math.round(parseFloat(v) * 100) : null;
}
export const fileSize = (b: number) => b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB` : `${(b / 1024 ** 3).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} GB`;
