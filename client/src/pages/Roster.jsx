import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  UserPlus,
  KeyRound,
  Copy,
  Trash2,
  Download,
  ShieldCheck,
  Users as UsersIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  RoleBadge,
  Select,
  EmptyState,
  cn,
} from '../components/ui';
import { dateInputValue } from '../lib/format';

export default function Roster() {
  const { user } = useAuth();
  const toast = useToast();

  const [date, setDate] = useState(dateInputValue());
  const [roster, setRoster] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [roleForDay, setRoleForDay] = useState('helper');
  const [mode, setMode] = useState('existing'); // existing | new
  const [userId, setUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [creds, setCreds] = useState(null); // { username, password } to reveal

  const [membersOpen, setMembersOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('student');
  const [addingMember, setAddingMember] = useState(false);

  const loadRoster = useCallback(async (d) => {
    setLoading(true);
    try {
      const res = await api.get('/roster/' + d);
      setRoster(res.roster);
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadUsers = useCallback(async () => {
    try {
      const res = await api.get('/roster/users');
      setAllUsers(res.users);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }, [toast]);

  useEffect(() => {
    loadRoster(date);
  }, [date, loadRoster]);

  const helpers = roster.filter((r) => r.role_for_day === 'helper');
  const students = roster.filter((r) => r.role_for_day === 'student');

  const addToRoster = async () => {
    setSaving(true);
    try {
      const body = {
        date,
        roleForDay,
        username: username.trim() || undefined,
        password: password || undefined,
      };
      if (mode === 'existing') {
        if (!userId) {
          toast.push('Choose a class member.', 'error');
          setSaving(false);
          return;
        }
        body.userId = Number(userId);
      } else {
        if (!fullName.trim()) {
          toast.push('Enter the member name.', 'error');
          setSaving(false);
          return;
        }
        body.fullName = fullName.trim();
      }
      const res = await api.post('/roster', body);
      setCreds(res);
      setAddOpen(false);
      setUsername('');
      setPassword('');
      setFullName('');
      await loadRoster(date);
      await loadUsers();
      toast.push(`${res.roleForDay} added to ${res.date}.`, 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (id) => {
    try {
      const res = await api.post(`/roster/${id}/regenerate-password`);
      setCreds({ username: roster.find((r) => r.id === id)?.username || '—', password: res.password, reset: true });
      toast.push('New password generated.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const removeEntry = async (id) => {
    if (!window.confirm('Remove this person from the day? Their credentials will be deleted too.')) return;
    try {
      await api.del('/roster/' + id);
      await loadRoster(date);
      toast.push('Removed from roster.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const addMember = async () => {
    if (!memberName.trim()) return;
    setAddingMember(true);
    try {
      await api.post('/roster/users', { full_name: memberName.trim(), base_role: memberRole });
      setMemberName('');
      await loadUsers();
      toast.push('Class member added.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const removeMember = async (id, name) => {
    if (!window.confirm(`Remove ${name} from the class list? This deletes their data.`)) return;
    try {
      await api.del('/roster/users/' + id);
      await loadUsers();
      await loadRoster(date);
      toast.push('Member removed.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const copySummary = () => {
    const lines = [];
    lines.push(`Korana roster — ${date}`);
    lines.push('');
    if (helpers.length) {
      lines.push('HELPERS');
      helpers.forEach((r) => lines.push(`  ${r.full_name}  |  user: ${r.username}`));
      lines.push('');
    }
    if (students.length) {
      lines.push('STUDENTS IN LAB');
      students.forEach((r) => lines.push(`  ${r.full_name}  |  user: ${r.username}`));
    }
    navigator.clipboard.writeText(lines.join('\n'));
    toast.push('Summary copied — passwords must be shared separately.', 'success');
  };

  const exportCsv = () => {
    const rows = [['date', 'name', 'role', 'username']];
    roster.forEach((r) => rows.push([date, r.full_name, r.role_for_day, r.username]));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `korana-roster-${date}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copyCreds = async (text, label) => {
    await navigator.clipboard.writeText(text);
    toast.push(`${label} copied.`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Daily roster</h2>
          <p className="text-sm text-muted">
            Set who is a helper and who is in the lab each day, with day-only credentials.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={copySummary}>
            <Copy className="h-3.5 w-3.5" /> Copy summary
          </Button>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add to day
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-surface p-3 shadow-soft">
        <CalendarClock className="h-4 w-4 text-accent" />
        <label className="text-sm font-medium text-ink-2">Date</label>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-auto" />
        <span className="ml-auto text-xs text-muted">
          Credentials only work on this date.
        </span>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted">Loading…</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <RosterColumn
            title="Helper team"
            accent="helper"
            entries={helpers}
            empty="No helpers assigned for this day."
            onReset={resetPassword}
            onRemove={removeEntry}
          />
          <RosterColumn
            title="Students in lab"
            accent="student"
            entries={students}
            empty="No students assigned for this day."
            onReset={resetPassword}
            onRemove={removeEntry}
          />
        </div>
      )}

      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <UsersIcon className="h-4 w-4 text-accent" /> Class members ({allUsers.length})
          </div>
          <Button variant="secondary" size="sm" onClick={() => setMembersOpen(true)}>
            Manage
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted">
          Keep the whole class list here so adding people to a day is quick. Your own account (
          {user?.full_name}) is admin and cannot be deleted.
        </p>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={`Add to roster — ${date}`} size="lg" footer={
        <>
          <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button onClick={addToRoster} loading={saving}>Assign credentials</Button>
        </>
      }>
        <div className="space-y-4">
          <Field label="Role for the day">
            <SegmentedPicker
              options={[
                { value: 'helper', label: 'Helper (outside)' },
                { value: 'student', label: 'Student (in lab)' },
              ]}
              value={roleForDay}
              onChange={setRoleForDay}
            />
          </Field>

          <Field label="Add">
            <SegmentedPicker
              options={[
                { value: 'existing', label: 'Existing member' },
                { value: 'new', label: 'New member' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </Field>

          {mode === 'existing' ? (
            <Field label="Class member">
              <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Choose a member…</option>
                {allUsers
                  .filter((u) => u.base_role !== 'admin')
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.base_role})
                    </option>
                  ))}
              </Select>
            </Field>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name *">
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Eric Mugisha" />
              </Field>
              <Field label="Base role">
                <Select value={memberRole} onChange={(e) => setMemberRole(e.target.value)}>
                  <option value="student">Student</option>
                  <option value="helper">Helper</option>
                </Select>
              </Field>
            </div>
          )}

          <div className="rounded-xl border border-dashed border-border-strong bg-surface-2 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
              <KeyRound className="h-3.5 w-3.5" /> Credentials (leave blank to auto-generate)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Username">
                <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="auto-generated" />
              </Field>
              <Field label="Password">
                <Input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="auto-generated" />
              </Field>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!creds}
        onClose={() => setCreds(null)}
        title={creds?.reset ? 'New password generated' : 'Credentials assigned'}
        size="sm"
        footer={<Button onClick={() => setCreds(null)}>Done</Button>}
      >
        <p className="mb-4 text-sm text-muted">
          Share these with {creds?.roleForDay === 'helper' ? 'the helper' : 'the student'}. They will only work on{' '}
          <span className="font-semibold text-ink">{creds?.date}</span>.
        </p>
        <div className="space-y-3">
          <CredRow label="Username" value={creds?.username} onCopy={() => copyCreds(creds?.username, 'Username')} />
          <CredRow label="Password" value={creds?.password} onCopy={() => copyCreds(creds?.password, 'Password')} />
        </div>
      </Modal>

      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title="Class members" size="lg">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Full name" />
          <Select value={memberRole} onChange={(e) => setMemberRole(e.target.value)} className="sm:w-40">
            <option value="student">Student</option>
            <option value="helper">Helper</option>
          </Select>
          <Button onClick={addMember} loading={addingMember} disabled={!memberName.trim()}>
            Add
          </Button>
        </div>
        <div className="max-h-80 divide-y overflow-y-auto rounded-lg border">
          {allUsers.length === 0 && (
            <p className="p-6 text-center text-sm text-muted">No members yet.</p>
          )}
          {allUsers.map((u) => (
            <div key={u.id} className="flex items-center gap-3 px-4 py-3">
              <ShieldCheck className={cn('h-4 w-4', u.base_role === 'admin' ? 'text-admin' : 'text-muted/50')} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-2">{u.full_name}</p>
                {u.phone && <p className="text-[11px] text-muted">{u.phone}</p>}
              </div>
              <RoleBadge role={u.base_role} />
              {u.base_role !== 'admin' && (
                <Button size="sm" variant="ghost" onClick={() => removeMember(u.id, u.full_name)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function SegmentedPicker({ options, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border-strong bg-surface-2 p-0.5">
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

function CredRow({ label, value, onCopy }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-surface-2 px-3 py-2.5">
      <span className="w-20 shrink-0 text-xs text-muted">{label}</span>
      <code className="flex-1 font-mono text-sm font-semibold text-ink">{value}</code>
      <button onClick={onCopy} className="rounded-md p-1 text-muted hover:bg-surface hover:text-ink" title="Copy">
        <Copy className="h-4 w-4" />
      </button>
    </div>
  );
}

function RosterColumn({ title, accent, entries, empty, onReset, onRemove }) {
  return (
    <Card>
      <div className={cn('border-b px-5 py-3.5', accent === 'helper' ? 'text-helper' : 'text-student')}>
        <p className="text-sm font-semibold">
          {title} <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{entries.length}</span>
        </p>
      </div>
      <div className="divide-y">
        {entries.length === 0 && (
          <div className="p-5">
            <EmptyState icon={<UserPlus className="h-7 w-7" />} title={empty} />
          </div>
        )}
        {entries.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink-2">{r.full_name}</p>
              <code className="text-[11px] text-muted">{r.username}</code>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onReset(r.id)}>
              <KeyRound className="h-3.5 w-3.5" /> Reset
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onRemove(r.id)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
