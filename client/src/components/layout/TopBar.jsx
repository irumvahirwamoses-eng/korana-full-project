import { useLocation } from 'react-router-dom';
import { useState } from 'react';
import { Menu, EyeOff, Sun, Moon, Siren, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { getSocket } from '../../lib/socket';
import { api } from '../../lib/api';
import { Select, cn } from '../ui';

const TITLES = {
  '/': 'Dashboard',
  '/chat': 'Chat',
  '/help': 'Help & Support',
  '/projects': 'Project Library',
  '/roster': 'Daily Roster',
};

function DarkModeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('korana.dark', next ? '1' : '0');
  };
  return (
    <button
      onClick={toggle}
      title="Toggle theme"
      className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

function StatusSelector() {
  const { user, refreshMe } = useAuth();
  const { refreshUsers } = useData();
  if (!user) return null;
  const onChange = async (status) => {
    try {
      await api.put('/users/me/status', { status });
      getSocket().emit('status:update', { status });
      await Promise.all([refreshMe(), refreshUsers()]);
    } catch {
      /* ignore */
    }
  };
  return (
    <Select
      value={user.status}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-auto rounded-lg border-0 bg-surface-2 px-2.5 pr-7 text-xs font-medium text-ink-2 hover:bg-border/40"
    >
      <option value="online">Online</option>
      <option value="in_lab">In lab</option>
      <option value="outside">Outside</option>
    </Select>
  );
}

function PanicButton() {
  const { user } = useAuth();
  const toast = useToast();
  if (!user || (user.effectiveRole !== 'student' && user.effectiveRole !== 'helper')) return null;
  return (
    <button
      onClick={() => {
        getSocket().emit('panic');
        toast.push('Emergency signal sent to helpers.', 'warning');
      }}
      title="Emergency — notify helpers quietly"
      className="rounded-lg p-2 text-danger transition hover:bg-danger/10"
    >
      <Siren className="h-[18px] w-[18px]" />
    </button>
  );
}

export default function TopBar({ onMenu, onQuickHide }) {
  const location = useLocation();
  const { connected } = useData();
  const title = TITLES[location.pathname] || 'Korana';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-surface/90 px-3 backdrop-blur sm:px-5">
      <button onClick={onMenu} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink lg:hidden">
        <Menu className="h-5 w-5" />
      </button>

      <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight text-ink">{title}</h1>

      <div className="ml-auto flex items-center gap-1">
        <span className="mr-1 hidden items-center gap-1 text-[11px] text-muted sm:flex" title={connected ? 'Realtime connected' : 'Reconnecting'}>
          {connected ? <Wifi className="h-3.5 w-3.5 text-helper" /> : <WifiOff className="h-3.5 w-3.5 text-warning" />}
        </span>
        <StatusSelector />
        <div className="mx-1 hidden h-5 w-px bg-border sm:block" />
        <PanicButton />
        <button
          onClick={onQuickHide}
          title="Quick hide (Ctrl+H)"
          className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
        >
          <EyeOff className="h-[18px] w-[18px]" />
        </button>
        <DarkModeToggle />
      </div>
    </header>
  );
}
