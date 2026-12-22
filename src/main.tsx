import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import '@fontsource-variable/commissioner/wght.css';
import './styles.css';
import { DEMO } from './api/index.ts';
import { StoreProvider, useStore } from './ui/store.tsx';
import { Shell } from './ui/shell.tsx';
import { Empty } from './ui/parts.tsx';
import { Home } from './pages/home.tsx';
import { Search } from './pages/search.tsx';
import { Game } from './pages/game.tsx';
import { Library, Play } from './pages/library.tsx';
import { Wallet } from './pages/wallet.tsx';
import { Auth } from './pages/auth.tsx';
import { Dev } from './pages/dev.tsx';
import { Editor } from './pages/editor.tsx';

function Private({ children }: { children: React.ReactNode }) {
  const { me } = useStore(), l = useLocation();
  if (me === undefined) return <div className="wrap wait" aria-busy="true" />;
  return me ? children : <Navigate to={`/giris?sonra=${encodeURIComponent(l.pathname + l.search)}`} replace />;
}
function Top() { const { pathname } = useLocation(); useEffect(() => { window.scrollTo(0, 0); }, [pathname]); return null; }

const Router = DEMO ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('root')!).render(<StrictMode><Router><StoreProvider><Top /><Routes>
  <Route path="/oyna/:slug" element={<Private><Play /></Private>} />
  <Route element={<Shell />}>
    <Route index element={<Home />} />
    <Route path="ara" element={<Search />} />
    <Route path="oyun/:slug" element={<Game />} />
    <Route path="kutuphane/:slug?" element={<Private><Library /></Private>} />
    <Route path="cuzdan" element={<Private><Wallet /></Private>} />
    <Route path="giris" element={<Auth key="g" mode="login" />} />
    <Route path="kayit" element={<Auth key="k" mode="register" />} />
    <Route path="gelistirici" element={<Dev />} />
    <Route path="gelistirici/oyun/:id" element={<Private><Editor /></Private>} />
    <Route path="*" element={<div className="wrap"><Empty title="Böyle bir sayfa yok">Adres değişmiş ya da yanlış yazılmış olabilir.</Empty></div>} />
  </Route>
</Routes></StoreProvider></Router></StrictMode>);
