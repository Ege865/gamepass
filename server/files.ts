import { randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import { ApiError } from '../shared/types.ts';
import { fileSize } from '../shared/rules.ts';

/** İstek gövdesini belleğe almadan diske yazar, sınırı aşarsa keser. */
export async function receive(dir: string, body: ReadableStream | null, max: number) {
  if (!body) throw new ApiError('Dosya gelmedi. Yeniden seçip dene.');
  const tmp = join(dir, 'tmp', randomBytes(12).toString('hex'));
  let size = 0;
  const cap = new Transform({ transform(chunk, _e, cb) { size += chunk.length; size > max ? cb(new ApiError(`Dosya çok büyük. En fazla ${fileSize(max)} yükleyebilirsin.`, 413)) : cb(null, chunk); } });
  try { await pipeline(Readable.fromWeb(body as never), cap, createWriteStream(tmp)); } catch (e) { await rm(tmp, { force: true }); throw e instanceof ApiError ? e : new ApiError('Yükleme yarıda kesildi. Yeniden dene.'); }
  return { tmp, size };
}

/** Uzantıya değil dosyanın ilk baytlarına bakar; SVG ve HTML bilerek dışarıda. */
export async function saveImage(dir: string, tmp: string) {
  const f = await open(tmp), b = Buffer.alloc(12); await f.read(b, 0, 12, 0); await f.close();
  const ext = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
  if (!ext) { await rm(tmp, { force: true }); throw new ApiError('Bu dosya JPG, PNG ya da WebP değil.', 415); }
  const name = `${randomBytes(12).toString('hex')}.${ext}`;
  await rename(tmp, join(dir, 'media', name)); return name;
}

export interface Zip { file: yauzl.ZipFile; entries: Map<string, yauzl.Entry> }
export function openZip(path: string): Promise<Zip> {
  return new Promise((ok, no) => yauzl.open(path, { lazyEntries: false, autoClose: false }, (err, file) => {
    if (err) return no(err);
    const entries = new Map<string, yauzl.Entry>();
    file.on('entry', (e: yauzl.Entry) => { if (!e.fileName.endsWith('/')) entries.set(e.fileName, e); });
    file.on('end', () => ok({ file, entries })); file.on('error', no);
  }));
}
export const readEntry = (z: Zip, e: yauzl.Entry) => new Promise<Readable>((ok, no) => z.file.openReadStream(e, (err, s) => err ? no(err) : ok(s)));

/** Zip'i doğrular; içinde index.html varsa tarayıcıda oynatılacak kök klasörü döner. */
export async function inspectBuild(tmp: string) {
  let z: Zip;
  try { z = await openZip(tmp); } catch { throw new ApiError('Bu dosya açılabilen bir .zip değil. Oyununu zip olarak paketleyip yeniden yükle.', 415); }
  z.file.close();
  if (!z.entries.size) throw new ApiError('Zip dosyası boş.');
  const index = [...z.entries.keys()].filter(n => /(^|\/)index\.html$/.test(n) && !n.startsWith('__MACOSX')).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  return index !== undefined && index.split('/').length <= 2 ? index.slice(0, -'index.html'.length) : null;
}

const MIME: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', wasm: 'application/wasm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', txt: 'text/plain; charset=utf-8' };
export function mimeOf(name: string): { type: string; encoding?: string } {
  const p = name.toLowerCase().split('.'); let ext = p.pop()!, encoding: string | undefined;
  if (ext === 'br' || ext === 'gz') { encoding = ext === 'br' ? 'br' : 'gzip'; ext = p.pop() ?? ''; }
  return { type: MIME[ext] ?? 'application/octet-stream', encoding };
}
