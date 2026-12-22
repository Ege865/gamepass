import { ApiError, type Api } from '../../shared/types.ts';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError('Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.', 0); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(d?.error ?? 'Beklenmeyen bir sorun oldu. Yeniden dene.', r.status, d?.fields);
  return d as T;
}
/** fetch yükleme ilerlemesi vermediği için XHR. */
function upload<T>(method: string, path: string, file: File, on: (p: number) => void): Promise<T> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open(method, `/api${path}`); x.responseType = 'json'; x.setRequestHeader('content-type', 'application/octet-stream');
    x.upload.onprogress = e => e.lengthComputable && on(e.loaded / e.total);
    x.onload = () => x.status < 300 ? ok(x.response as T) : no(new ApiError(x.response?.error ?? 'Yükleme başarısız oldu. Yeniden dene.', x.status));
    x.onerror = () => no(new ApiError('Yükleme yarıda kesildi. Bağlantını kontrol edip yeniden dene.', 0)); x.send(file);
  });
}
const e = encodeURIComponent;
export const http: Api = {
  me: () => call('GET', '/me'), register: i => call('POST', '/register', i), login: (email, password) => call('POST', '/login', { email, password }), logout: () => call('POST', '/logout', {}),
  becomeDeveloper: studio => call('POST', '/developer', { studio }),
  games: () => call('GET', '/games'), game: s => call('GET', `/games/${e(s)}`), buy: (id, price) => call('POST', `/games/${id}/buy`, { price }),
  library: () => call('GET', '/library'), ledger: () => call('GET', '/ledger'),
  playUrl: async id => (await call<{ url: string }>('GET', `/games/${id}/play`)).url, downloadUrl: id => `/api/games/${id}/download`,
  devGames: () => call('GET', '/dev/games'), devGame: id => call('GET', `/dev/games/${id}`), createGame: title => call('POST', '/dev/games', { title }), updateGame: (id, f) => call('PATCH', `/dev/games/${id}`, f),
  uploadCover: (id, f, on) => upload('PUT', `/dev/games/${id}/cover`, f, on), addShot: (id, f, on) => upload('POST', `/dev/games/${id}/shots`, f, on), removeShot: (id, s) => call('DELETE', `/dev/games/${id}/shots/${s}`),
  uploadBuild: (id, f, on) => upload('PUT', `/dev/games/${id}/build?name=${e(f.name)}`, f, on), setPublished: (id, on) => call('POST', `/dev/games/${id}/publish`, { on }), deleteGame: id => call('DELETE', `/dev/games/${id}`),
};
