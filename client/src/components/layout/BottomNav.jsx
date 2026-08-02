import { NavLink } from 'react-router-dom';
import { useNavItems } from './Sidebar';
import { cn } from '../ui';

export default function BottomNav() {
  const items = useNavItems();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors',
              isActive ? 'text-accent' : 'text-muted'
            )
          }
        >
          <item.icon className="h-5 w-5" />
          <span>{item.label}</span>
          {!!item.badge && item.badge > 0 && (
            <span className="absolute right-1/2 top-1 translate-x-4 rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-4 text-accent-contrast">
              {item.badge > 99 ? '99+' : item.badge}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
