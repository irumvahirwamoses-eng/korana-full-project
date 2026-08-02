import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Handshake, ShieldCheck, Zap, FolderArchive, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Field, Input, Spinner } from '../components/ui';

const FEATURES = [
  { icon: Zap, title: 'Realtime help', text: 'Ask for help and get a helper in your private room instantly.' },
  { icon: FolderArchive, title: 'Project library', text: 'Pre-built projects ready to download whenever you need them.' },
  { icon: ShieldCheck, title: 'Daily credentials', text: 'Your login works only for the day you are scheduled.' },
];

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const today = new Date().toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      toast.push(`Welcome back, ${user.full_name.split(' ')[0]}!`, 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-sidebar p-10 lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-admin/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-contrast">
            <Handshake className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight text-sidebar-ink">Korana</p>
            <p className="text-xs text-sidebar-muted">Class support room</p>
          </div>
        </div>

        <div className="relative">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-sidebar-ink">
            Nobody sits for the practical alone.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-sidebar-muted">
            Helpers outside, students in the lab, one shared workspace. Chat, share projects,
            and get unstuck without leaving your seat.
          </p>

          <div className="mt-10 grid max-w-md gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex items-start gap-3 rounded-xl bg-white/5 p-4">
                <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-medium text-sidebar-ink">{f.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-sidebar-muted">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-sidebar-muted">
          Built by students, for students · Level 5
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-contrast">
              <Handshake className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-semibold tracking-tight text-ink">Korana</p>
              <p className="text-xs text-muted">Class support room</p>
            </div>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Sign in</h1>
            <p className="mt-1 text-sm text-muted">{today}</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <Field label="Username">
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. eric01"
                autoFocus
                autoComplete="username"
                required
              />
            </Field>

            <Field label="Password">
              <div className="relative">
                <Input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password for today"
                  autoComplete="current-password"
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && (
              <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" size="lg" loading={loading} disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs leading-relaxed text-muted">
            Your username and password are assigned to you for the day by your class admin.
            <br />
            If you don't have credentials, ask the class admin for today's schedule.
          </p>
        </div>
      </div>
    </div>
  );
}
