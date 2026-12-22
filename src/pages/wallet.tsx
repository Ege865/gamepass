import { Link } from 'react-router';
import { api } from '../api/index.ts';
import { money } from '../../shared/rules.ts';
import { useLoad, useStore, useTitle } from '../ui/store.tsx';
import { date, Failed } from '../ui/parts.tsx';

const KIND = { grant: 'Başlangıç kredisi', purchase: 'Satın alma', sale: 'Satış geliri' };
export function Wallet() {
  const { me } = useStore(), { data, error, reload } = useLoad(() => api.ledger(), []); useTitle('Kredi hareketleri');
  if (error) return <div className="wrap"><Failed text={error} retry={reload} /></div>;
  return <div className="wrap wallet"><h1>Kredi hareketleri</h1><p className="now">Kullanılabilir kredin <b>{money(me!.balance)}</b></p>
    {data ? <table><thead><tr><th>Tarih</th><th>Hareket</th><th>Oyun</th><th className="num">Tutar</th></tr></thead><tbody>{data.map(r => <tr key={r.id}><td>{date(r.at)}</td><td>{KIND[r.kind]}</td><td>{r.slug ? <Link to={`/oyun/${r.slug}`}>{r.title}</Link> : ''}</td><td className={`num${r.amount > 0 ? ' plus' : ''}`}>{r.amount > 0 ? '+' : ''}{money(r.amount)}</td></tr>)}</tbody></table> : <div className="sk line" />}
    <p className="fine">Krediler demo içindir. Yükleme, çekme ya da gerçek para karşılığı yoktur.</p></div>;
}
