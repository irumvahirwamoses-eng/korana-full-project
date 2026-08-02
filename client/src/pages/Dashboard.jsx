import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  LifeBuoy,
  FolderArchive,
  MessageSquare,
  Pin,
  Megaphone,
  CheckCircle2,
  Circle,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Avatar, Button, Card, EmptyState, Input, RoleBadge, StatusPill } from '../components/ui';
import { timeAgo, todayLabel } from '../lib/format';

const STAGES = [
  { key: 'setup', label: 'Environment & setup' },
  { key: 'database', label: 'Database design' },
  { key: 'backend', label: 'Backend logic' },
  { key: 'frontend', label: 'Frontend UI' },
  { key: 'testing', label: 'Testing' },
  { key: 'review', label: 'Final review' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const { onlineIds, users, announcements, requests, unread } = useData();
  const toast = useToast();
  const [projectsCount, setProjectsCount] = useState(null);
  const [progress, setProgress] = useState({});
  const [annMsg, setAnnMsg] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  const canPost = user?.effectiveRole === 'admin' || user?.effectiveRole === 'helper';

  useEffect(() => {
    api.get('/projects').then((d) => setProjectsCount(d.projects.length)).catch(() => {});
    if (user?.effectiveRole === 'student') {
      api.get('/progress/mine').then((d) => {
        const map = {};
        d.progress.forEach((p) => (map[p.stage_key] = p));
        setProgress(map);
      }).catch(() => {});
    }
  }, [user?.effectiveRole]);

  const openRequests = requests.filter((r) => r.status === 'open');
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);

  const postAnnouncement = async () => {
    const message = annMsg.trim();
    if (!message) return;
    try {
      await api.post('/announcements', { message, pinned: annPinned });
      setAnnMsg('');
      setAnnPinned(false);
      toast.push('Announcement posted.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const toggleStage = async (stage) => {
    try {
      const res = await api.put('/progress/mine', { stage_key: stage.key, note: progress[stage.key]?.note || '' });
      setProgress((prev) => ({ ...prev, [stage.key]: res.progress }));
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const onlineNow = onlineIds.size;
  const presentUsers = users.filter((u) => onlineIds.has(u.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight text-ink">
          {user?.full_name.split(' ')[0]}, ready for the day?
        </h2>
        <p className="text-sm text-muted">
          {todayLabel()} · You are signed in as <RoleBadge role={user?.effectiveRole} className="align-middle" />
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Online now" value={onlineNow} />
        <StatCard icon={LifeBuoy} label="Open help requests" value={openRequests.length} to="/help" />
        <StatCard icon={FolderArchive} label="Projects available" value={projectsCount ?? '—'} to="/projects" />
        <StatCard icon={MessageSquare} label="Unread messages" value={totalUnread} to="/chat" />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-3">
          <Card>
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Megaphone className="h-4 w-4 text-accent" />
                Announcements
              </div>
              <Link to="/chat" className="text-xs font-medium text-accent hover:underline">
                Open chat
              </Link>
            </div>

            {canPost && (
              <div className="border-b p-4">
                <div className="flex gap-2">
                  <Input
                    value={annMsg}
                    onChange={(e) => setAnnMsg(e.target.value)}
                    placeholder="Post an update for the whole class…"
                    onKeyDown={(e) => e.key === 'Enter' && postAnnouncement()}
                  />
                  <Button onClick={postAnnouncement} disabled={!annMsg.trim()}>
                    Post
                  </Button>
                </div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[color:var(--accent)]"
                  />
                  Pin to top
                </label>
              </div>
            )}

            <div className="divide-y">
              {announcements.length === 0 && (
                <div className="p-6">
                  <EmptyState
                    icon={<Megaphone className="h-8 w-8" />}
                    title="No announcements yet"
                    hint="Important updates from helpers and the admin will appear here."
                  />
                </div>
              )}
              {announcements.slice(0, 6).map((a) => (
                <div key={a.id} className="flex gap-3 px-5 py-3.5">
                  {a.pinned === 1 ? (
                    <Pin className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  ) : (
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-border-strong" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm leading-relaxed text-ink-2">{a.message}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {a.author_name || 'Unknown'} · {timeAgo(a.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {user?.effectiveRole === 'student' && (
            <Card>
              <div className="flex items-center justify-between border-b px-5 py-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <CheckCircle2 className="h-4 w-4 text-helper" />
                  My progress
                </div>
                <span className="text-xs text-muted">
                  {STAGES.filter((s) => progress[s.key]).length}/{STAGES.length} done
                </span>
              </div>
              <div className="divide-y">
                {STAGES.map((s) => {
                  const done = !!progress[s.key];
                  return (
                    <button
                      key={s.key}
                      onClick={() => toggleStage(s)}
                      className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface-2"
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-helper" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-border-strong" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink-2">{s.label}</p>
                        {progress[s.key]?.updated_at && (
                          <p className="text-[11px] text-muted">Marked {timeAgo(progress[s.key].updated_at)}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5 lg:col-span-2">
          <Card>
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Users className="h-4 w-4 text-accent" />
                Who's around
              </div>
              <span className="text-xs text-muted">{onlineNow} online</span>
            </div>
            <div className="divide-y">
              {presentUsers.length === 0 && (
                <p className="px-5 py-6 text-center text-xs text-muted">Only you are online right now.</p>
              )}
              {presentUsers.slice(0, 12).map((u) => (
                <div key={u.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={u.full_name} role={u.base_role} size="sm" online />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-2">{u.full_name}</p>
                    <p className="text-[11px] text-muted capitalize">{u.base_role}</p>
                  </div>
                  <StatusPill status={u.status} />
                </div>
              ))}
            </div>
          </Card>

          {(user?.effectiveRole === 'helper' || user?.effectiveRole === 'admin') && (
            <Card>
              <div className="flex items-center justify-between border-b px-5 py-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <LifeBuoy className="h-4 w-4 text-accent" />
                  Open requests
                </div>
                <Link to="/help" className="flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="divide-y">
                {openRequests.length === 0 && (
                  <p className="px-5 py-6 text-center text-xs text-muted">No one needs help right now.</p>
                )}
                {openRequests.slice(0, 5).map((r) => (
                  <Link key={r.id} to="/help" className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-2">{r.topic}</p>
                      <p className="text-[11px] text-muted">{r.requester_name}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                      Open
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, to }) {
  const inner = (
    <Card className="p-4 transition hover:shadow-lift">
      <div className="flex items-center justify-between">
        <Icon className="h-5 w-5 text-accent" />
        <span className="text-xl font-semibold tracking-tight text-ink">{value}</span>
      </div>
      <p className="mt-2 text-xs text-muted">{label}</p>
    </Card>
  );
  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}
