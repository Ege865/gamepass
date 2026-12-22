import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, DEMO } from '../api/index.ts';
import type { ApiError, FieldErrors } from '../../shared/types.ts';
import { checkEmail, checkName, checkPassword, checkStudio, money, START_CREDIT } from '../../shared/rules.ts';
import { useStore, useTitle } from '../ui/store.tsx';
import { Field } from '../ui/parts.tsx';

const CHECK: Record<string, (v: string) => string> = { name: checkName, email: checkEmail, password: checkPassword, studio: checkStudio };
export function Auth({ mode }: { mode: 'login' | 'register' }) {
  const reg = mode === 'register', { setMe, toast, games } = useStore(), nav = useNavigate(), [sp] = useSearchParams(), after = sp.get('sonra') ?? '', next = /^\/(?![/\\])/.test(after) ? after : '';
  const [dev, setDev] = useState(sp.get('tip') === 'gelistirici'), [v, setV] = useState({ name: '', email: '', password: '', studio: '' }), [e, setE] = useState<FieldErrors>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false); useTitle(reg ? 'Kayıt ol' : 'Giriş yap');
  const need = [...(reg ? ['name'] : []), 'email', ...(DEMO ? [] : ['password']), ...(reg && dev ? ['studio'] : [])];
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (x: React.ChangeEvent<HTMLInputElement>) => { setV({ ...v, [k]: x.target.value }); if (e[k]) setE({ ...e, [k]: '' }); }, onBlur: () => { if (reg && v[k]) setE({ ...e, [k]: CHECK[k]!(v[k]) }); } });
  const send = async (x: React.FormEvent<HTMLFormElement>) => {
    x.preventDefault(); const form = x.currentTarget, f: FieldErrors = {}; for (const k of need) { const m = k === 'password' && !reg ? (v.password ? '' : 'Şifreni yaz.') : CHECK[k]!(v[k as keyof typeof v]); if (m) f[k] = m; } setE(f); setErr('');
    const focus = () => requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()); if (Object.keys(f).length) return focus();
    setBusy(true); try { const m = reg ? await api.register({ name: v.name, email: v.email, password: v.password, ...(dev && { studio: v.studio }) }) : await api.login(v.email, v.password); setMe(m); toast(reg ? `Hoş geldin ${m.name}. ${money(START_CREDIT)} kredin hazır.` : `Hoş geldin ${m.name}.`); nav(next || (reg && dev ? '/gelistirici' : '/'), { replace: true }); } catch (q) { const a = q as ApiError; setE(a.fields ?? {}); if (!Object.keys(a.fields ?? {}).length) setErr(a.message); focus(); setBusy(false); }
  };
  const tail = next ? `?sonra=${encodeURIComponent(next)}` : '', art = games?.slice(0, 6) ?? [];
  return <div className={`wrap auth${art.length ? '' : ' solo'}`}><div className="card"><h1>{reg ? 'Hesap oluştur' : 'Giriş yap'}</h1><p className="lead1">{reg ? `Her yeni hesap ${money(START_CREDIT)} krediyle başlar.` : 'Kayıt olduğun Gmail adresini kullan.'}</p>
    <form onSubmit={send} noValidate>{reg && <fieldset className="kind"><legend className="sr">Hesap türü</legend>{([[false, 'Oyuncu', 'Oyun alır ve oynar'], [true, 'Geliştirici', 'Ayrıca oyun yükler ve satar']] as const).map(([d, t, s]) => <label key={t} className={dev === d ? 'on' : ''}><input type="radio" name="tip" checked={dev === d} onChange={() => setDev(d)} /><b>{t}</b><span>{s}</span></label>)}</fieldset>}
      {reg && <Field label="Ad soyad" error={e.name}>{p => <input {...p} autoComplete="name" {...bind('name')} />}</Field>}
      <Field label="Gmail adresi" error={e.email} hint={reg ? 'Örnek: adin@gmail.com' : undefined}>{p => <input {...p} type="email" inputMode="email" autoComplete="email" {...bind('email')} />}</Field>
      {reg && dev && <Field label="Stüdyo adı" error={e.studio} hint="Oyunlarının sayfasında geliştirici olarak görünür.">{p => <input {...p} autoComplete="organization" {...bind('studio')} />}</Field>}
      {!DEMO && <Field label="Şifre" error={e.password} hint={reg ? 'En az 8 karakter. Gmail şifreni kullanma.' : undefined}>{p => <input {...p} type="password" autoComplete={reg ? 'new-password' : 'current-password'} {...bind('password')} />}</Field>}
      {err && <p className="err" role="alert">{err}</p>}<button className="btn big full" disabled={busy}>{busy ? 'Bekle…' : reg ? (dev ? 'Geliştirici hesabı aç' : 'Hesap oluştur') : 'Giriş yap'}</button></form>
    <p className="swap">{reg ? <>Hesabın var mı? <Link to={`/giris${tail}`}>Giriş yap</Link></> : <>Hesabın yok mu? <Link to={`/kayit${tail}`}>Kayıt ol</Link></>}</p></div>
    {art.length > 0 && <div className="wall" aria-hidden>{art.map(g => <img key={g.id} src={g.cover} alt="" />)}</div>}</div>;
}
