import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Globe, Monitor, X } from 'lucide-react';
import type { GameSummary, Platform } from '../../shared/types.ts';
import { PLATFORMS, priceLabel } from '../../shared/rules.ts';

/** Giriş bileti içinde oynat işareti. */
export const Mark = () => <svg className="mark" viewBox="0 0 36 24" aria-hidden="true"><path d="M3 0h30a3 3 0 0 1 3 3v5a4 4 0 0 0 0 8v5a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3v-5a4 4 0 0 0 0-8V3a3 3 0 0 1 3-3Z" /><path d="M14 6.200v11.600a.8.8 0 0 0 1.200.7l9.600-5.800a.8.8 0 0 0 0-1.400l-9.600-5.800a.8.8 0 0 0-1.200.7Z" /></svg>;
export const date = (t: number) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
export const platformName = (p: Platform) => PLATFORMS.find(([k]) => k === p)![1];

export const Price = ({ g, owned }: { g: Pick<GameSummary, 'price'>; owned?: boolean }) => owned ? <span className="price own">Kütüphanende</span> : <span className="price">{priceLabel(g.price)}</span>;
export const Platforms = ({ list }: { list: Platform[] }) => <span className="plats">{list.includes('web') && <span title="Tarayıcıda oynanır"><Globe size={15} aria-hidden /></span>}{list.some(p => p !== 'web') && <span title={list.filter(p => p !== 'web').map(platformName).join(', ')}><Monitor size={15} aria-hidden /></span>}<span className="sr">{list.map(platformName).join(', ')}</span></span>;
export const Tags = ({ list }: { list: string[] }) => <ul className="tags">{list.map(t => <li key={t}><Link to={`/ara?tur=${encodeURIComponent(t)}`}>{t}</Link></li>)}</ul>;

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) { return <div className="empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>; }
export const Failed = ({ text, retry }: { text: string; retry?: () => void }) => <div className="empty" role="alert"><h2>Bu sayfa açılamadı</h2><p>{text}</p>{retry ? <button className="btn" onClick={retry}>Yeniden dene</button> : <Link className="btn" to="/">Mağazaya dön</Link>}</div>;

export function Field({ label, hint, error, children, count }: { label: string; hint?: ReactNode; error?: string; count?: string; children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode }) {
  const id = useId();
  return <div className={`field${error ? ' bad' : ''}`}><div className="lab"><label htmlFor={id}>{label}</label>{count && <span className="count">{count}</span>}</div>{children({ id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-n` : undefined })}{(error || hint) && <p className="note" id={`${id}-n`}>{error || hint}</p>}</div>;
}

export function Modal({ open, onClose, label, className = '', children }: { open: boolean; onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = r.current!; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={r} className={`modal ${className}`} aria-label={label} onClose={onClose} onPointerDown={e => { if (e.target === r.current) onClose(); }}><div className="sheet"><button className="x" onClick={onClose} aria-label="Kapat"><X size={20} /></button>{children}</div></dialog>;
}

/** Yatay, parmakla kaydırılabilen şerit. Konum her zaman gerçek kaydırmadan okunur, böylece hareket yarıda kesilebilir. */
export function useStrip(n: number) {
  const ref = useRef<HTMLDivElement>(null), [i, setI] = useState(0);
  const go = (k: number, smooth = true) => { const el = ref.current; if (!el || !n) return; const t = (k + n) % n; el.scrollTo({ left: t * el.clientWidth, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); };
  const onScroll = () => { const el = ref.current!; setI(Math.min(n - 1, Math.round(el.scrollLeft / el.clientWidth))); };
  return { ref, i, go, onScroll };
}
export const Arrows = ({ i, go, of }: { i: number; go: (n: number) => void; of: string }) => <><button className="arr l" onClick={() => go(i - 1)} aria-label={`Önceki ${of}`}><ChevronLeft size={30} /></button><button className="arr r" onClick={() => go(i + 1)} aria-label={`Sonraki ${of}`}><ChevronRight size={30} /></button></>;

export function Gallery({ shots, title }: { shots: string[]; title: string }) {
  const [big, setBig] = useState(false), a = useStrip(shots.length), b = useStrip(shots.length), thumbs = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = thumbs.current, el = t?.children[a.i] as HTMLElement | undefined; if (t && el) t.scrollTo({ left: el.offsetLeft - t.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' }); }, [a.i]);
  const keys = (s: typeof a) => (e: React.KeyboardEvent) => { if (e.key === 'ArrowRight') { e.preventDefault(); s.go(s.i + 1, false); } if (e.key === 'ArrowLeft') { e.preventDefault(); s.go(s.i - 1, false); } };
  const many = shots.length > 1;
  return <section className="gallery" aria-label="Ekran görüntüleri" onKeyDown={keys(a)}>
    <div className="stage"><div className="strip" ref={a.ref} onScroll={a.onScroll}>{shots.map((s, i) => <button key={s} tabIndex={i === a.i ? 0 : -1} onClick={() => { setBig(true); requestAnimationFrame(() => b.go(i, false)); }} aria-label={`${i + 1}. ekran görüntüsünü büyüt`}><img src={s} alt={`${title}, ${i + 1}. ekran görüntüsü`} loading={i ? 'lazy' : 'eager'} /></button>)}</div>{many && <Arrows i={a.i} go={a.go} of="görüntü" />}</div>
    {many && <div className="thumbs" ref={thumbs}>{shots.map((s, i) => <button key={s} aria-current={i === a.i} onClick={() => a.go(i)} aria-label={`${i + 1}. görüntü`}><img src={s} alt="" /></button>)}</div>}
    <Modal open={big} onClose={() => { setBig(false); a.go(b.i, false); }} label={`${title} ekran görüntüleri`} className="light"><div className="strip" ref={b.ref} onScroll={b.onScroll} onKeyDown={e => { e.stopPropagation(); keys(b)(e); }} tabIndex={0}>{shots.map(s => <div key={s}><img src={s} alt="" loading="lazy" /></div>)}</div>{many && <Arrows i={b.i} go={b.go} of="görüntü" />}<p className="pos">{b.i + 1} / {shots.length}</p></Modal>
  </section>;
}
export const plain = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]!);
