import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ChevronDown, Search } from 'lucide-react';
import { api, DEMO } from '../api/index.ts';
import { GENRES, money, priceLabel } from '../../shared/rules.ts';
import { useStore } from './store.tsx';
import { Mark, plain } from './parts.tsx';

function Menu({ label, children, className = '' }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  const r = useRef<HTMLDetailsElement>(null), l = useLocation();
  useEffect(() => { if (r.current) r.current.open = false; }, [l]);
  useEffect(() => {
    const shut = (e: Event) => { const d = r.current; if (d?.open && !(e.target instanceof Node && d.contains(e.target))) d.open = false; }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && r.current?.open) { r.current.open = false; r.current.querySelector('summary')!.focus(); } };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', esc); return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', esc); };
  }, []);
  return <details ref={r} className={`menu ${className}`}><summary>{label}<ChevronDown size={16} aria-hidden /></summary><div className="drop">{children}</div></details>;
}

function SearchBox() {
  const { games } = useStore(), nav = useNavigate(), [sp] = useSearchParams(), l = useLocation(), [q, setQ] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(-1);
  useEffect(() => { setQ(l.pathname === '/ara' ? sp.get('q') ?? '' : ''); setOpen(false); }, [l.pathname, sp]);
  const hits = q.trim() ? (games ?? []).filter(g => plain(g.title).includes(plain(q.trim()))).slice(0, 5) : [];
  const show = open && hits.length > 0;
  return <form className="search" role="search" onSubmit={e => { e.preventDefault(); setOpen(false); const h = show ? hits[at] : undefined; nav(h ? `/oyun/${h.slug}` : `/ara?q=${encodeURIComponent(q.trim())}`); }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <input type="search" id="magaza-ara" role="combobox" aria-expanded={show} aria-controls="oneriler" aria-autocomplete="list" aria-activedescendant={show && at >= 0 ? `o${at}` : undefined} aria-label="Mağazada ara" placeholder="Mağazada ara" autoComplete="off" value={q} onChange={e => { setQ(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(true)}
      onKeyDown={e => { if (e.key === 'ArrowDown' && show) { e.preventDefault(); setAt((at + 1) % hits.length); } if (e.key === 'ArrowUp' && show) { e.preventDefault(); setAt((at <= 0 ? hits.length : at) - 1); } if (e.key === 'Escape') setOpen(false); }} />
    <button aria-label="Ara"><Search size={18} /></button>
    {show && <ul className="hits" id="oneriler" role="listbox">{hits.map((g, i) => <li key={g.id} id={`o${i}`} role="option" aria-selected={i === at}><Link tabIndex={-1} to={`/oyun/${g.slug}`}><img src={g.cover} alt="" /><span>{g.title}<small>{priceLabel(g.price)}</small></span></Link></li>)}</ul>}
  </form>;
}

export function Shell() {
  const { me, setMe, toast } = useStore(), l = useLocation(), nav = useNavigate(), store = l.pathname === '/' || /^\/(ara|oyun)/.test(l.pathname);
  // Hesap, korumalı sayfadan ayrıldıktan sonra boşaltılır; yoksa o sayfa araya girip giriş ekranına yönlendirir.
  const leaving = useRef(false); useEffect(() => { if (leaving.current && l.pathname === '/') { leaving.current = false; setMe(null); } }, [l.pathname, setMe]);
  return <>
    <a className="skip" href="#icerik">İçeriğe geç</a>
    {DEMO && <p className="demo">Bu bir önizleme. Açtığın hesap ve yüklediklerin yalnızca bu tarayıcıda durur.</p>}
    <header className="top"><div className="wrap">
      <Link to="/" className="brand"><Mark />GamePass</Link>
      <nav aria-label="Ana menü"><NavLink to="/" className={store ? 'active' : ''} end>Mağaza</NavLink><NavLink to="/kutuphane">Kütüphane</NavLink><NavLink to="/gelistirici">Geliştirici</NavLink></nav>
      <div className="acct">{me ? <><Link to="/cuzdan" className="bal" aria-label={`Bakiye ${money(me.balance)}`}>{money(me.balance)}</Link>
        <Menu className="end" label={<span className="who">{me.name}</span>}><p className="mail">{me.email}</p><Link to="/kutuphane">Kütüphanem</Link><Link to="/cuzdan">Kredi hareketleri</Link><Link to="/gelistirici">{me.studio ? 'Geliştirici paneli' : 'Geliştirici hesabı aç'}</Link>
          <button onClick={async () => { await api.logout().catch(() => {}); toast('Çıkış yaptın.'); if (l.pathname === '/') setMe(null); else { leaving.current = true; nav('/'); } }}>Çıkış yap</button></Menu></>
        : me === null && <><Link to="/giris" className="in">Giriş yap</Link><Link to="/kayit" className="btn sm">Kayıt ol</Link></>}</div>
    </div></header>
    {store && <div className="subwrap"><div className="wrap"><nav className="sub" aria-label="Mağaza menüsü">
      <Menu label="Türler"><div className="cols">{GENRES.map(g => <Link key={g} to={`/ara?tur=${encodeURIComponent(g)}`}>{g}</Link>)}</div></Menu>
      <Link to="/ara?sirala=yeni">Yeni çıkanlar</Link><Link to="/ara?fiyat=0" className="opt">Ücretsiz</Link><Link to="/ara" className="opt">Tüm oyunlar</Link><SearchBox /></nav></div></div>}
    <main id="icerik" tabIndex={-1}><Outlet /></main>
    <footer><div className="wrap"><span className="brand"><Mark />GamePass</span><p>Bağımsız oyun mağazası. Buradaki krediler yalnızca demo içindir, gerçek para değeri taşımaz.</p><nav aria-label="Alt menü"><Link to="/ara">Tüm oyunlar</Link><Link to="/gelistirici">Oyun yükle</Link></nav></div></footer>
  </>;
}
