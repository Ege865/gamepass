import { Link, useSearchParams } from 'react-router';
import type { GameSummary } from '../../shared/types.ts';
import { GENRES } from '../../shared/rules.ts';
import { useStore, useTitle } from '../ui/store.tsx';
import { date, Empty, Failed, plain, Platforms, Price } from '../ui/parts.tsx';

const PRICES: [string, string][] = [['', 'Tüm fiyatlar'], ['0', 'Ücretsiz'], ['5', '$5 ve altı'], ['10', '$10 ve altı'], ['20', '$20 ve altı']];
const SORT: Record<string, [string, (a: GameSummary, b: GameSummary) => number]> = {
  yeni: ['Yeniden eskiye', (a, b) => b.releasedAt - a.releasedAt], cok: ['Çok satanlar', (a, b) => b.sales - a.sales], artan: ['Fiyat: düşükten yükseğe', (a, b) => a.price - b.price], azalan: ['Fiyat: yüksekten düşüğe', (a, b) => b.price - a.price], ad: ['Ada göre', (a, b) => a.title.localeCompare(b.title, 'tr')],
};
export function Search() {
  const { games, error, reload, me } = useStore(), [sp, set] = useSearchParams(), q = sp.get('q') ?? '', tur = sp.getAll('tur'), fiyat = sp.get('fiyat') ?? '', studio = sp.get('studyo') ?? '', sort = SORT[sp.get('sirala') ?? ''] ? sp.get('sirala')! : 'yeni';
  const title = studio || (q ? `“${q}” için sonuçlar` : tur.length === 1 ? tur[0]! : 'Tüm oyunlar'); useTitle(title);
  if (error && !games) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  const put = (k: string, v: string) => set(p => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); return n; }, { replace: true, preventScrollReset: true });
  const flip = (g: string) => set(p => { const n = new URLSearchParams(p), a = n.getAll('tur'); n.delete('tur'); (a.includes(g) ? a.filter(x => x !== g) : [...a, g]).forEach(x => n.append('tur', x)); return n; }, { replace: true });
  const k = plain(q.trim()), list = (games ?? []).filter(g => (!k || plain(`${g.title} ${g.studio} ${g.short} ${g.genres.join(' ')}`).includes(k)) && tur.every(t => g.genres.includes(t)) && (fiyat === '' || g.price <= Number(fiyat) * 100) && (!studio || g.studio === studio)).sort(SORT[sort]![1]);
  return <div className="wrap find"><h1>{title}</h1>
    <div className="cols2"><section className="results" aria-busy={!games}>
      <div className="bar"><p role="status">{games ? `${list.length} oyun` : ''}</p><label>Sırala <select value={sort} onChange={e => put('sirala', e.target.value)}>{Object.entries(SORT).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}</select></label></div>
      {!games && [1, 2, 3, 4].map(i => <div key={i} className="sk line" />)}
      {list.map(g => <Link key={g.id} to={`/oyun/${g.slug}`} className="row wide"><img src={g.cover} alt="" loading="lazy" /><span className="t"><b>{g.title}</b><small><Platforms list={g.platforms} />{g.genres.join(', ')}</small></span><time>{date(g.releasedAt)}</time><Price g={g} owned={me?.owned.includes(g.id)} /></Link>)}
      {games && !games.length ? <Empty title="Mağazada henüz oyun yok" action={<Link className="btn" to="/gelistirici">Oyun yükle</Link>}>Yayınlanan oyunlar burada listelenir.</Empty> : games && !list.length && <Empty title="Eşleşen oyun yok" action={<button className="btn" onClick={() => set({})}>Filtreleri temizle</button>}>Daha kısa bir arama yaz ya da filtreleri azalt.</Empty>}
    </section>
    <aside className="filters"><fieldset><legend>Fiyat</legend>{PRICES.map(([v, l]) => <label key={v}><input type="radio" name="fiyat" checked={fiyat === v} onChange={() => put('fiyat', v)} />{l}</label>)}</fieldset><fieldset><legend>Tür</legend>{GENRES.map(g => <label key={g}><input type="checkbox" checked={tur.includes(g)} onChange={() => flip(g)} />{g}<span>{(games ?? []).filter(x => x.genres.includes(g)).length}</span></label>)}</fieldset></aside></div>
  </div>;
}
