import { forwardRef } from 'react';
import { X, Loader2 } from 'lucide-react';

export function cn(...parts) {
  return parts.filter(Boolean).join(' ');
}

const btnVariants = {
  primary:
    'bg-accent text-accent-contrast hover:bg-accent-strong shadow-soft disabled:opacity-50',
  secondary:
    'bg-surface border border-border-strong text-ink hover:bg-surface-2 disabled:opacity-50',
  ghost: 'text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50',
  danger: 'bg-danger text-white hover:opacity-90 shadow-soft disabled:opacity-50',
  success: 'bg-helper text-white hover:opacity-90 shadow-soft disabled:opacity-50',
  outlineAccent: 'border border-accent/40 text-accent hover:bg-accent-soft disabled:opacity-50',
};

const btnSizes = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
  iconSm: 'h-8 w-8 p-0',
  icon: 'h-10 w-10 p-0',
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        btnVariants[variant],
        btnSizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});

export function Card({ className = '', children }) {
  return (
    <div className={cn('rounded-xl border bg-surface shadow-soft', className)}>{children}</div>
  );
}

export function Field({ label, hint, children, htmlFor }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={htmlFor} className="text-xs font-medium tracking-wide text-muted">
          {label}
        </label>
      )}
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
        className
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
        className
      )}
      {...props}
    />
  );
});

export const Select = forwardRef(function Select({ className = '', children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full appearance-none rounded-lg border border-border-strong bg-surface px-3 pr-8 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});

const roleStyles = {
  admin: 'bg-admin/10 text-admin border-admin/20',
  helper: 'bg-helper/10 text-helper border-helper/20',
  student: 'bg-student/10 text-student border-student/20',
};

const roleLabels = { admin: 'Admin', helper: 'Helper', student: 'Student' };

export function RoleBadge({ role, className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4',
        roleStyles[role] || roleStyles.student,
        className
      )}
    >
      {roleLabels[role] || role}
    </span>
  );
}

const avatarColors = { admin: 'bg-admin', helper: 'bg-helper', student: 'bg-student' };

export function Avatar({ name, role = 'student', size = 'md', online, className = '' }) {
  const initials = name
    ? name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
    : '?';
  const sizes = {
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-9 w-9 text-xs',
    lg: 'h-12 w-12 text-sm',
  };
  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <div
        className={cn(
          'flex items-center justify-center rounded-full font-semibold text-white',
          avatarColors[role] || 'bg-muted',
          sizes[size]
        )}
      >
        {initials}
      </div>
      {online !== undefined && (
        <span
          className={cn(
            'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-surface',
            online ? 'bg-helper' : 'bg-muted/60'
          )}
        />
      )}
    </div>
  );
}

export function StatusPill({ status }) {
  const styles = {
    online: 'bg-helper/10 text-helper',
    in_lab: 'bg-warning/10 text-warning',
    outside: 'bg-admin/10 text-admin',
  };
  const labels = { online: 'Online', in_lab: 'In lab', outside: 'Outside' };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4',
        styles[status] || styles.online
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {labels[status] || status}
    </span>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={cn('animate-spin text-accent', className)} />;
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  if (!open) return null;
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        className={cn(
          'relative z-10 flex max-h-[92vh] w-full flex-col rounded-t-2xl border bg-surface shadow-lift sm:rounded-2xl',
          widths[size]
        )}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer &&         <div className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-strong px-6 py-12 text-center">
      {icon && <div className="text-muted/60">{icon}</div>}
      <div>
        <p className="text-sm font-medium text-ink-2">{title}</p>
        {hint && <p className="mt-1 max-w-sm text-xs text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={cn('animate-pulse rounded-lg bg-border/60', className)} />;
}

export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div className={cn('inline-flex items-center gap-0.5 rounded-lg border border-border-strong bg-surface-2 p-0.5', className)}>
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-medium transition',
            value === opt.value ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
