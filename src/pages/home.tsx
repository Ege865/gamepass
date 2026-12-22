import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Pause, Play } from 'lucide-react';
import type { GameSummary } from '../../shared/types.ts';
import { GENRES } from '../../shared/rules.ts';
import { useStore, useTitle } from '../ui/store.tsx';
import { Arrows, Failed, Platforms, Price, Tags, useStrip } from '../ui/parts.tsx';

function Slide({ g, owned, live }: { g: GameSummary; owned: boolean; live: boolean }) {
  const [hov, setHov] = useState(-1), to = `/oyun/${g.slug}`;
  return <article className="slide" inert={!live} onPointerLeave={() => setHov(-1)}>
    <Link to={to} className="art" aria-label={g.title}><img src={g.cover} alt="" />{g.shots.slice(0, 4).map((s, i) => <img key={s} className={`over${hov === i ? ' on' : ''}`} src={s} alt="" />)}</Link>
    <div className="info"><h3><Link to={to}>{g.title}</Link></h3><div className="mini">{g.shots.slice(0, 4).map((s, i) => <img key={s} src={s} alt="" onPointerEnter={() => setHov(i)} />)}</div><p>{g.short}</p><Tags list={g.genres} /><div className="foot"><Price g={g} owned={owned} /><Platforms list={g.platforms} /></div></div>
  </article>;
}
function Featured({ list }: { list: GameSummary[] }) {
  const { me } = useStore(), s = useStrip(list.length), [auto, setAuto] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches), hold = useRef(false), go = useRef(s.go); go.current = s.go;
  useEffect(() => { if (!auto || list.length < 2) return; const t = setInterval(() => { if (!hold.current && !document.hidden) go.current(s.i + 1); }, 6500); return () => clearInterval(t); }, [auto, s.i, list.length]);
  return <section className="feat" aria-label="Öne çıkanlar" onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }} onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}>
    <h2>Öne çıkanlar</h2>
    <div className="stage"><div className="strip" ref={s.ref} onScroll={s.onScroll}>{list.map((g, i) => <Slide key={g.id} g={g} live={i === s.i} owned={!!me?.owned.includes(g.id)} />)}</div>{list.length > 1 && <Arrows i={s.i} go={s.go} of="oyun" />}</div>
    {list.length > 1 && <div className="dots">{list.map((g, i) => <button key={g.id} aria-label={g.title} aria-current={i === s.i} onClick={() => s.go(i)} />)}<button className="pp" onClick={() => setAuto(!auto)} aria-label={auto ? 'Otomatik geçişi durdur' : 'Otomatik geçişi başlat'}>{auto ? <Pause size={14} /> : <Play size={14} />}</button></div>}
  </section>;
}

const TABS: [string, string, (g: GameSummary[]) => GameSummary[], string][] = [
  ['yeni', 'Yeni çıkanlar', g => g, 'sirala=yeni'],
  ['cok', 'Çok satanlar', g => g.filter(x => x.sales > 0).sort((a, b) => b.sales - a.sales), 'sirala=cok'],
  ['ucuz', '$10 ve altı', g => g.filter(x => x.price <= 1000).sort((a, b) => b.price - a.price), 'fiyat=10'],
  ['bedava', 'Ücretsiz', g => g.filter(x => x.price === 0), 'fiyat=0'],
];
function Lists({ games }: { games: GameSummary[] }) {
  const { me } = useStore(), [t, setT] = useState(0), [h, setH] = useState(0), rows = TABS[t]![2](games).slice(0, 8), g = rows[Math.min(h, rows.length - 1)];
  const tab = (n: number) => { setT(n); setH(0); };
  return <section className="lists" aria-label="Oyun listeleri">
    <div className="tabs" role="tablist" onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = (t + d + TABS.length) % TABS.length; tab(n); (e.currentTarget.children[n] as HTMLElement).focus(); } }}>{TABS.map(([k, l], i) => <button key={k} id={`t-${k}`} role="tab" aria-selected={i === t} aria-controls="liste" tabIndex={i === t ? 0 : -1} onClick={() => tab(i)}>{l}</button>)}</div>
    <div className="split" id="liste" role="tabpanel" aria-labelledby={`t-${TABS[t]![0]}`}>
      <div className="rows">{rows.map((x, i) => <Link key={x.id} to={`/oyun/${x.slug}`} className={`row${x === g ? ' on' : ''}`} onPointerEnter={() => setH(i)} onFocus={() => setH(i)}><img src={x.cover} alt="" loading="lazy" /><span className="t"><b>{x.title}</b><small><Platforms list={x.platforms} />{x.genres.join(', ')}</small></span><Price g={x} owned={me?.owned.includes(x.id)} /></Link>)}
        {!rows.length && <div className="none"><b>{t === 1 ? 'Henüz satış yok' : 'Bu listede oyun yok'}</b><p>{t === 1 ? 'İlk satın almadan sonra en çok satan oyunlar burada sıralanır.' : 'Diğer listelere göz atabilirsin.'}</p></div>}
        {rows.length > 0 && <Link className="more" to={`/ara?${TABS[t]![3]}`}>Tümünü göster</Link>}</div>
      {g && <aside className="peek" key={g.id}><h3>{g.title}</h3><p>{g.short}</p>{g.shots.slice(0, 3).map(s => <img key={s} src={s} alt="" />)}</aside>}
    </div>
  </section>;
}

const Ticket = () => <svg viewBox="0 0 420 260" aria-hidden="true"><g transform="rotate(-7 210 130)"><path fill="#7cc6f5" d="M34 34h352a14 14 0 0 1 14 14v52a30 30 0 0 0 0 60v52a14 14 0 0 1-14 14H34a14 14 0 0 1-14-14v-52a30 30 0 0 0 0-60V48a14 14 0 0 1 14-14Z" /><path stroke="#0f1a25" strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" d="M296 50v160" /><path fill="#0f1a25" d="M126 84v92a7 7 0 0 0 10.600 6l76-46a7 7 0 0 0 0-12l-76-46a7 7 0 0 0-10.600 6Z" /><g fill="#0f1a25"><rect x="326" y="84" width="40" height="8" /><rect x="326" y="102" width="40" height="4" /><rect x="326" y="114" width="40" height="12" /><rect x="326" y="134" width="40" height="4" /><rect x="326" y="146" width="40" height="8" /><rect x="326" y="164" width="40" height="12" /></g></g></svg>;

export function Home() {
  const { games, error, reload, me } = useStore(); useTitle();
  if (error && !games) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  if (!games) return <div className="wrap" aria-busy="true"><div className="sk hero" /><div className="sk line" /><div className="sk line" /><div className="sk line" /></div>;
  if (!games.length) return <div className="wrap"><section className="opening"><div><h1>Mağaza açıldı, ilk oyun seninki olabilir</h1><p>Henüz yüklenmiş oyun yok. Yayınlanan ilk oyun bu alanda öne çıkar ve oyuncular demo kredileriyle satın alabilir.</p><div className="acts"><Link className="btn big" to="/gelistirici">{me?.studio ? 'Oyun yükle' : 'Geliştirici hesabı aç'}</Link>{!me && <Link className="btn ghost big" to="/kayit">Oyuncu olarak kayıt ol</Link>}</div></div><Ticket /></section></div>;
  const genres = GENRES.map(n => ({ n, g: games.filter(g => g.genres.includes(n)) })).filter(x => x.g.length), used = new Set<number>();
  return <div className="wrap home">
    <Featured list={games.slice(0, 6)} /><Lists games={games} />
    <section aria-label="Türler"><h2>Türe göre göz at</h2><div className="genres">{genres.map(({ n, g }) => { const p = g.find(x => !used.has(x.id)) ?? g[0]!; used.add(p.id); return <Link key={n} to={`/ara?tur=${encodeURIComponent(n)}`}><img src={p.shots[0] ?? p.cover} alt="" loading="lazy" /><span>{n}</span></Link>; })}</div></section>
    <section className="devband"><div><h2>Oyununu GamePass’e koy</h2><p>Oyun dosyanı, ekran görüntülerini ve açıklamanı yükle, fiyatını sen belirle. Her satışın kredisi hesabına geçer.</p></div><Link className="btn big" to="/gelistirici">{me?.studio ? 'Geliştirici paneline git' : 'Geliştirici hesabı aç'}</Link></section>
  </div>;
}
