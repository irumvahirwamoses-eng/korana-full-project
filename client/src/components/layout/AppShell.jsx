import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Siren, X } from 'lucide-react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import BottomNav from './BottomNav';
import Decoy from '../Decoy';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';

export default function AppShell() {
  const { user, today } = useAuth();
  const { panics, dismissPanic } = useData();
  const [menuOpen, setMenuOpen] = useState(false);
  const [decoy, setDecoy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (localStorage.getItem('korana.dark') === '1') {
      document.documentElement.classList.add('dark');
    }
  }, []);

  useEffect(() => {
    if (!user) navigate('/login', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setDecoy((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <TopBar onMenu={() => setMenuOpen(true)} onQuickHide={() => setDecoy(true)} />

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 pb-24 sm:px-6 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <BottomNav />

      {panics.length > 0 && (
        <div className="fixed inset-x-3 top-16 z-[60] mx-auto max-w-xl">
          {panics.map((p) => (
            <div
              key={p.at}
              className="mb-2 flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 shadow-lift backdrop-blur"
            >
              <Siren className="h-5 w-5 shrink-0 text-warning" />
              <div className="flex-1 text-sm">
                <span className="font-semibold text-ink">{p.fromName}</span>
                <span className="text-ink-2"> requested urgent help.</span>
              </div>
              <button onClick={() => dismissPanic(p.at)} className="rounded-md p-1 text-muted hover:bg-white/10 hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Decoy active={decoy} onExit={() => setDecoy(false)} />
    </div>
  );
}
