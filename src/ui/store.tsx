import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '../api/index.ts';
import type { GameSummary, Me } from '../../shared/types.ts';

interface Toast { id: number; text: string; bad?: boolean; out?: boolean }
interface Store { me: Me | null | undefined; setMe: (m: Me | null) => void; games: GameSummary[] | null; error: string; reload: () => Promise<void>; toast: (text: string, bad?: boolean) => void }
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(), [games, setGames] = useState<GameSummary[] | null>(null), [error, setError] = useState(''), [toasts, setToasts] = useState<Toast[]>([]), n = useRef(0);
  const reload = useCallback(async () => { try { setGames(await api.games()); setError(''); } catch (e) { setError((e as Error).message); } }, []);
  useEffect(() => { api.me().then(setMe, () => setMe(null)); void reload(); }, [reload]);
  const toast = useCallback((text: string, bad = false) => {
    const id = ++n.current; setToasts(t => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts(t => t.map(x => x.id === id ? { ...x, out: true } : x)), 4200); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  }, []);
  const v = useMemo(() => ({ me, setMe, games, error, reload, toast }), [me, games, error, reload, toast]);
  return <Ctx value={v}>{children}<div className="toasts" role="status" aria-live="polite">{toasts.map(t => <p key={t.id} className={`toast${t.bad ? ' bad' : ''}${t.out ? ' out' : ''}`}>{t.text}</p>)}</div></Ctx>;
}

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [s, set] = useState<{ data: T | null; error: string }>({ data: null, error: '' }), run = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { const k = ++run.current; try { const data = await fn(); if (k === run.current) set({ data, error: '' }); } catch (e) { if (k === run.current) set({ data: null, error: (e as Error).message }); } }, deps);
  useEffect(() => { set({ data: null, error: '' }); void load(); }, [load]);
  return { ...s, reload: load, setData: (data: T) => set({ data, error: '' }) };
}
export const useTitle = (t?: string) => useEffect(() => { document.title = t ? `${t} | GamePass` : 'GamePass'; }, [t]);
