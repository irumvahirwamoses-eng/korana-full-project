import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, MessageSquare, LifeBuoy, FolderArchive, CalendarClock, LogOut, Handshake, Code2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Avatar, RoleBadge, cn } from '../ui';

export function useNavItems() {
  const { user } = useAuth();
  const { unread } = useData();
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);
  const items = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/chat', label: 'Chat', icon: MessageSquare, badge: totalUnread },
    { to: '/help', label: 'Help', icon: LifeBuoy },
    { to: '/projects', label: 'Projects', icon: FolderArchive },
    { to: '/codelab', label: 'CodeLab', icon: Code2 },
  ];
  if (user?.effectiveRole === 'admin') {
    items.push({ to: '/roster', label: 'Roster', icon: CalendarClock });
  }
  return items;
}

function NavItems({ onNavigate }) {
  const items = useNavItems();
  return (
    <nav className="flex flex-col gap-1 px-3">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive ? 'bg-accent text-accent-contrast' : 'text-sidebar-muted hover:bg-white/5 hover:text-sidebar-ink'
            )
          }
        >
          <item.icon className="h-[18px] w-[18px]" />
          <span className="flex-1">{item.label}</span>
          {!!item.badge && item.badge > 0 && (
            <span className={cn('flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold', 'bg-white/20 text-white')}>
              {item.badge}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-5 py-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-contrast shadow-soft">
        <Handshake className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-tight text-sidebar-ink">Korana</p>
        <p className="text-[11px] text-sidebar-muted">Class support room</p>
      </div>
    </div>
  );
}

export default function Sidebar({ onNavigate, open }) {
  const { user, logout } = useAuth();
  const { connected } = useData();

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onNavigate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onNavigate]);

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-ink/50 lg:hidden" onClick={onNavigate} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-sidebar transition-transform duration-200 ease-out lg:translate-x-0',
          open ? 'translate-x-0 shadow-lift' : '-translate-x-full'
        )}
      >
        <Brand />
        <NavItems onNavigate={onNavigate} />

        <div className="mt-auto flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2">
            <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-helper' : 'bg-warning')} />
            <span className="text-xs text-sidebar-muted">{connected ? 'Connected' : 'Reconnecting…'}</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <Avatar name={user?.full_name} role={user?.effectiveRole} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-sidebar-ink">{user?.full_name}</p>
              <RoleBadge role={user?.effectiveRole} className="mt-0.5" />
            </div>
            <button
              onClick={logout}
              title="Log out"
              className="rounded-md p-1.5 text-sidebar-muted transition hover:bg-white/10 hover:text-sidebar-ink"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
