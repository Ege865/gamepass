import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api/index.ts';
import type { GameDetail } from '../../shared/types.ts';
import { fileSize, money, priceLabel } from '../../shared/rules.ts';
import { useLoad, useStore, useTitle } from '../ui/store.tsx';
import { date, Failed, Gallery, Modal, platformName, Platforms, Price, Tags } from '../ui/parts.tsx';

function Buy({ g, open, close }: { g: GameDetail; open: boolean; close: () => void }) {
  const { me, setMe, reload } = useStore(), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false);
  if (!me) return null; const left = me.balance - g.price, poor = !done && left < 0;
  const buy = async () => { setBusy(true); setErr(''); try { const m = await api.buy(g.id, g.price); setDone(true); setMe(m); void reload(); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  return <Modal open={open} onClose={close} label={`${g.title} satın al`} className="buy"><img src={g.cover} alt="" /><div className="in" aria-live="polite">{done ? <><h2>{g.title} artık senin</h2><p>Kütüphanene eklendi. Kalan kredin {money(me.balance)}.</p><div className="acts">{g.web && <Link className="btn buyb" to={`/oyna/${g.slug}`}>Şimdi oyna</Link>}<Link className="btn" to={`/kutuphane/${g.slug}`}>Kütüphanede aç</Link></div></>
    : <><h2>{g.title}</h2><dl className="sum"><div><dt>Kredin</dt><dd>{money(me.balance)}</dd></div><div><dt>Fiyat</dt><dd>{priceLabel(g.price)}</dd></div><div className="tot"><dt>{poor ? 'Eksik' : 'Kalacak'}</dt><dd>{money(Math.abs(left))}</dd></div></dl>{poor && <p className="err">Kredin bu oyuna yetmiyor.</p>}{err && <p className="err" role="alert">{err}</p>}
      <div className="acts"><button className="btn buyb" onClick={buy} disabled={busy || poor}>{busy ? 'Alınıyor…' : g.price ? 'Satın al' : 'Kütüphaneme ekle'}</button><button className="btn ghost" onClick={close}>Vazgeç</button></div></>}</div></Modal>;
}

export function Game() {
  const { slug = '' } = useParams(), { me, games } = useStore(), nav = useNavigate(), l = useLocation(), { data: g, error, reload } = useLoad(() => api.game(slug), [slug]), [open, setOpen] = useState(false); useTitle(g?.title);
  if (error) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  if (!g) return <div className="wrap" aria-busy="true"><div className="sk ttl" /><div className="sk hero" /></div>;
  const owned = !!me?.owned.includes(g.id), mine = !!me?.studio && me.studio === g.studio;
  const like = (games ?? []).filter(x => x.id !== g.id).map(x => ({ x, n: x.genres.filter(t => g.genres.includes(t)).length })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 4).map(x => x.x);
  return <div className="gamepage"><div className="back" style={{ backgroundImage: `url("${g.shots[0] ?? g.cover}")` }} aria-hidden />
    <div className="wrap"><nav className="crumb" aria-label="Konum"><Link to="/ara">Tüm oyunlar</Link>{g.genres[0] && <><span aria-hidden>/</span><Link to={`/ara?tur=${encodeURIComponent(g.genres[0])}`}>{g.genres[0]}</Link></>}</nav>
      <h1>{g.title}</h1>
      <div className="lead"><Gallery shots={g.shots} title={g.title} /><aside className="about"><img src={g.cover} alt="" /><p>{g.short}</p><dl><div><dt>Geliştirici</dt><dd><Link to={`/ara?studyo=${encodeURIComponent(g.studio)}`}>{g.studio}</Link></dd></div><div><dt>Çıkış</dt><dd>{date(g.releasedAt)}</dd></div></dl><Tags list={g.genres} /></aside></div>
      <div className="body"><div>
        {mine ? <div className="buybar"><h2>Bu senin oyunun</h2><div className="pay"><span>{priceLabel(g.price)}</span><Link className="btn" to={`/gelistirici/oyun/${g.id}`}>Mağaza sayfasını düzenle</Link></div></div>
          : owned ? <div className="buybar own"><h2>{g.title} kütüphanende</h2><div className="pay">{g.web ? <Link className="btn buyb" to={`/oyna/${g.slug}`}>Şimdi oyna</Link> : <Link className="btn buyb" to={`/kutuphane/${g.slug}`}>Kütüphanede aç</Link>}</div></div>
          : <div className="buybar"><h2>{g.title} {g.price ? 'satın al' : 'oyna'}</h2><Platforms list={g.platforms} /><div className="pay"><span>{priceLabel(g.price)}</span><button className="btn buyb" onClick={() => me ? setOpen(true) : nav(`/giris?sonra=${encodeURIComponent(l.pathname)}`)}>{g.price ? 'Satın al' : 'Kütüphaneme ekle'}</button></div></div>}
        <section className="prose"><h2>Bu oyun hakkında</h2>{g.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</section>
      </div><aside className="facts"><h2>Dosya bilgileri</h2><dl><div><dt>Platform</dt><dd>{g.platforms.map(platformName).join(', ')}</dd></div><div><dt>Sürüm</dt><dd>{g.version}</dd></div><div><dt>Boyut</dt><dd>{fileSize(g.buildSize)}</dd></div><div><dt>Güncelleme</dt><dd>{date(g.updatedAt)}</dd></div></dl></aside></div>
      {like.length > 0 && <section><h2>Benzer oyunlar</h2><div className="cards">{like.map(x => <Link key={x.id} to={`/oyun/${x.slug}`}><img src={x.cover} alt="" loading="lazy" /><b>{x.title}</b><Price g={x} owned={me?.owned.includes(x.id)} /></Link>)}</div></section>}
    </div>{!mine && <Buy key={g.id} g={g} open={open} close={() => setOpen(false)} />}</div>;
}
