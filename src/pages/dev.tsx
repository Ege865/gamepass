import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api/index.ts';
import type { ApiError } from '../../shared/types.ts';
import { checkStudio, missing, money, priceLabel } from '../../shared/rules.ts';
import { useLoad, useStore, useTitle } from '../ui/store.tsx';
import { date, Failed, Field } from '../ui/parts.tsx';

function Join() {
  const { me, setMe, toast } = useStore(), [s, setS] = useState(''), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const send = async (x: React.FormEvent) => { x.preventDefault(); const m = checkStudio(s); if (m) return setE(m); setBusy(true); try { setMe(await api.becomeDeveloper(s)); toast('Geliştirici hesabın açıldı.'); } catch (q) { const a = q as ApiError; setE(a.fields?.studio || a.message); setBusy(false); } };
  return <div className="wrap join"><div><h1>Oyununu yükle, fiyatını sen belirle</h1><p>Oyun dosyanı, ekran görüntülerini ve açıklamanı ekle. Yayınladığın an mağazada görünür, her satışın kredisi hesabına geçer.</p>
    {me ? <form onSubmit={send} noValidate><Field label="Stüdyo adı" error={e} hint={`Hesabın ${me.name} (${me.email}) olarak kalır. Bu ad oyunlarında görünür.`}>{p => <input {...p} value={s} onChange={x => { setS(x.target.value); setE(''); }} />}</Field><button className="btn big" disabled={busy}>Geliştirici hesabı aç</button></form> : <div className="acts"><Link className="btn big" to="/kayit?tip=gelistirici">Geliştirici hesabı aç</Link><Link className="btn ghost big" to="/giris?sonra=/gelistirici">Hesabım var</Link></div>}</div>
    <ol><li><b>Zip dosyası</b><span>Oyununu .zip olarak yükle. İçinde index.html varsa tarayıcıda da oynanır.</span></li><li><b>Kapak ve ekran görüntüleri</b><span>JPG, PNG ya da WebP. Bir kapak ve en az bir görüntü yeterli.</span></li><li><b>Açıklama ve fiyat</b><span>$0 ile $1.000 arasında istediğin fiyat. Sonradan değiştirebilirsin.</span></li></ol></div>;
}
function Panel() {
  const { me, toast } = useStore(), nav = useNavigate(), { data, error, reload } = useLoad(() => api.devGames(), []), [t, setT] = useState(''), [e, setE] = useState(''), [busy, setBusy] = useState(false); useTitle('Geliştirici paneli');
  if (error) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  const add = async (x: React.FormEvent) => { x.preventDefault(); if (!t.trim()) return setE('Oyununa bir ad ver.'); setBusy(true); try { const g = await api.createGame(t); toast('Taslak oluşturuldu. Kaydettiklerin yayınlanana kadar gizli kalır.'); nav(`/gelistirici/oyun/${g.id}`); } catch (q) { setE((q as Error).message); setBusy(false); } };
  const sum = (k: 'sales' | 'revenue') => (data ?? []).reduce((a, g) => a + g[k], 0);
  return <div className="wrap panel"><div className="ph"><div><h1>{me!.studio}</h1>{data && data.length > 0 && <p>{sum('sales')} satış, {money(sum('revenue'))} gelir</p>}</div>
    <form onSubmit={add} noValidate><Field label="Yeni oyunun adı" error={e}>{p => <input {...p} maxLength={80} value={t} onChange={x => { setT(x.target.value); setE(''); }} />}</Field><button className="btn" disabled={busy}>Taslak oluştur</button></form></div>
    {!data ? <div className="sk line" /> : data.length ? <table className="mine"><thead><tr><th>Oyun</th><th>Durum</th><th className="num">Fiyat</th><th className="num">Satış</th><th className="num">Gelir</th><th>Güncelleme</th></tr></thead><tbody>{data.map(g => { const m = missing(g).length; return <tr key={g.id}><td><Link to={`/gelistirici/oyun/${g.id}`}>{g.cover ? <img src={g.cover} alt="" /> : <span className="noimg" />}{g.title}</Link></td><td data-l="Durum">{g.status === 'published' ? <span className="live">Yayında</span> : m ? `Taslak, ${m} eksik` : 'Taslak, yayına hazır'}</td><td className="num" data-l="Fiyat">{priceLabel(g.price)}</td><td className="num" data-l="Satış">{g.sales}</td><td className="num" data-l="Gelir">{money(g.revenue)}</td><td data-l="Güncelleme">{date(g.updatedAt)}</td></tr>; })}</tbody></table>
      : <div className="empty"><h2>Henüz oyunun yok</h2><p>Yukarıya oyununun adını yazıp taslağı oluştur. Dosyaları sonraki adımda eklersin.</p></div>}</div>;
}
export function Dev() { const { me } = useStore(); useTitle('Geliştirici'); if (me === undefined) return <div className="wrap wait" aria-busy="true" />; return me?.studio ? <Panel /> : <Join />; }
