import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  return useContext(ToastContext);
}

let idCounter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = ++idCounter;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      const timer = setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div className="fixed bottom-20 md:bottom-6 right-4 z-[80] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-3 rounded-xl border bg-surface px-4 py-3 shadow-lift animate-[slideUp_0.2s_ease]"
          >
            {t.type === 'success' && <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-helper" />}
            {t.type === 'error' && <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-danger" />}
            {t.type === 'warning' && <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-warning" />}
            {t.type === 'info' && <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-accent" />}
            <p className="flex-1 text-sm leading-snug text-ink">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="text-muted hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
