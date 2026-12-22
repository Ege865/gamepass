import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Download, Maximize, Play as PlayIcon } from 'lucide-react';
import { api, DEMO } from '../api/index.ts';
import { fileSize, priceLabel } from '../../shared/rules.ts';
import { useLoad, useTitle } from '../ui/store.tsx';
import { date, Empty, Failed, plain, platformName } from '../ui/parts.tsx';

export function Library() {
  const { slug } = useParams(), { data, error, reload } = useLoad(() => api.library(), []), [q, setQ] = useState(''), g = data?.find(x => x.slug === slug); useTitle(g?.title ?? 'Kütüphane');
  if (error) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  if (!data) return <div className="wrap" aria-busy="true"><div className="sk hero" /></div>;
  if (!data.length) return <div className="wrap"><Empty title="Kütüphanen henüz boş" action={<Link className="btn" to="/ara">Oyunlara göz at</Link>}>Aldığın oyunlar burada durur. Buradan oynar ya da indirirsin.</Empty></div>;
  const list = data.filter(x => plain(x.title).includes(plain(q.trim()))).sort((a, b) => a.title.localeCompare(b.title, 'tr')), url = g && api.downloadUrl(g.id);
  return <div className="lib"><aside className={slug ? 'picked' : ''}><input type="search" id="kutuphane-ara" aria-label="Kütüphanede ara" placeholder="Kütüphanede ara" value={q} onChange={e => setQ(e.target.value)} /><nav aria-label="Oyunların"><NavLink end to="/kutuphane" className="allg">Tüm oyunlar <span>{data.length}</span></NavLink>{list.map(x => <NavLink key={x.id} to={`/kutuphane/${x.slug}`}><img src={x.cover} alt="" />{x.title}</NavLink>)}{!list.length && <p>“{q}” ile eşleşen oyun yok.</p>}</nav></aside>
    <div className="shelf">{g ? <article><Link className="up" to="/kutuphane"><ArrowLeft size={18} />Tüm oyunlar</Link><div className="banner" style={{ backgroundImage: `url("${g.cover}")` }} role="img" aria-label={g.title} />
      <div className="playbar"><h1>{g.title}</h1><div className="acts">{g.web && <Link className="btn buyb big" to={`/oyna/${g.slug}`}><PlayIcon size={18} fill="currentColor" />Oyna</Link>}{url && <a className={`btn${g.web ? '' : ' buyb big'}`} href={url} download><Download size={18} />İndir ({fileSize(g.buildSize)})</a>}</div></div>
      <div className="body"><section className="prose">{g.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</section><aside className="facts"><dl><div><dt>Alındı</dt><dd>{date(g.purchasedAt)}</dd></div><div><dt>Ödenen</dt><dd>{priceLabel(g.paid)}</dd></div><div><dt>Platform</dt><dd>{g.platforms.map(platformName).join(', ')}</dd></div><div><dt>Sürüm</dt><dd>{g.version}</dd></div></dl><Link to={`/oyun/${g.slug}`}>Mağaza sayfası</Link></aside></div></article>
      : <><h1>Tüm oyunlar</h1><div className="cards lg">{data.map(x => <Link key={x.id} to={`/kutuphane/${x.slug}`}><img src={x.cover} alt="" /><b>{x.title}</b></Link>)}</div></>}</div></div>;
}

export function Play() {
  const { slug = '' } = useParams(), nav = useNavigate(), box = useRef<HTMLIFrameElement>(null), { data, error, reload } = useLoad(async () => { const g = await api.game(slug); return { g, url: await api.playUrl(g.id) }; }, [slug]); useTitle(data?.g.title);
  useEffect(() => { document.body.classList.add('playing'); return () => document.body.classList.remove('playing'); }, []);
  return <div className="play"><header><button onClick={() => nav(`/kutuphane/${slug}`)}><ArrowLeft size={18} />Kütüphane</button><b>{data?.g.title}</b>{data ? <button onClick={() => void box.current?.requestFullscreen?.().catch(() => {})}><Maximize size={18} />Tam ekran</button> : <span />}</header>
    {error ? <Failed text={error} retry={reload} /> : data && <iframe ref={box} src={data.url} title={data.g.title} {...(DEMO ? {} : { sandbox: 'allow-scripts allow-pointer-lock' })} allow="fullscreen; gamepad; autoplay" onLoad={() => box.current?.focus()} />}</div>;
}
