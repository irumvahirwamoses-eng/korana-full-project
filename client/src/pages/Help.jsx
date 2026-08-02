import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LifeBuoy, Plus, Send, CheckCircle2, MessageSquare, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Avatar, Button, Card, EmptyState, Field, Input, Modal, Textarea, cn } from '../components/ui';
import { timeAgo } from '../lib/format';

export default function Help() {
  const { user } = useAuth();
  const { requests } = useData();
  const toast = useToast();
  const navigate = useNavigate();

  const [openForm, setOpenForm] = useState(false);
  const [topic, setTopic] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isManager = user?.effectiveRole === 'admin' || user?.effectiveRole === 'helper';

  const open = useMemo(() => requests.filter((r) => r.status === 'open'), [requests]);
  const mine = useMemo(
    () =>
      isManager
        ? requests.filter((r) => r.status !== 'open' && (r.claimed_by === user?.id || r.requester_id === user?.id))
        : requests.filter((r) => r.requester_id === user?.id),
    [requests, isManager, user?.id]
  );

  const createRequest = async () => {
    if (!topic.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/help/requests', { topic, detail });
      setTopic('');
      setDetail('');
      setOpenForm(false);
      toast.push('Request sent to helpers.', 'success');
      if (res.request.requester_id === user?.id) {
        toast.push('Your request is in the queue.', 'info');
      }
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const claim = async (id) => {
    try {
      const res = await api.post(`/help/requests/${id}/claim`);
      toast.push(`You claimed "${res.request.topic}".`, 'success');
      navigate('/chat/' + res.roomId);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const close = async (id) => {
    try {
      await api.post(`/help/requests/${id}/close`);
      toast.push('Request closed.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const canCreate = user?.effectiveRole === 'student' || user?.effectiveRole === 'helper' || user?.effectiveRole === 'admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            {isManager ? 'Help queue' : 'Get help'}
          </h2>
          <p className="text-sm text-muted">
            {isManager
              ? 'Claim requests and join a private room with the student.'
              : 'Describe your problem and a helper will join you.'}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setOpenForm(true)}>
            <Plus className="h-4 w-4" /> Request help
          </Button>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <Clock className="h-4 w-4 text-warning" />
            {isManager ? 'Waiting for a helper' : 'Open requests'}
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted">{open.length}</span>
          </div>

          {open.length === 0 ? (
            <Card>
              <EmptyState
                icon={<LifeBuoy className="h-8 w-8" />}
                title="All clear"
                hint={isManager ? 'No students need help right now.' : 'You have no open requests.'}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {open.map((r) => (
                <Card key={r.id} className="p-4">
                  <div className="flex items-start gap-3">
                    {!isManager && <Avatar name={r.requester_name} size="sm" className="mt-0.5" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{r.topic}</p>
                      {r.detail && <p className="mt-0.5 line-clamp-3 text-sm text-muted">{r.detail}</p>}
                      <p className="mt-1 text-[11px] text-muted">
                        {r.requester_name || 'Student'} · {timeAgo(r.created_at)}
                      </p>
                    </div>
                    {isManager ? (
                      <Button size="sm" onClick={() => claim(r.id)} className="shrink-0">
                        <MessageSquare className="h-3.5 w-3.5" /> Claim
                      </Button>
                    ) : (
                      <span className="shrink-0 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                        Waiting
                      </span>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-helper" />
            {isManager ? 'Handled by you' : 'Your requests'}
          </div>

          {mine.length === 0 ? (
            <Card>
              <EmptyState
                icon={<LifeBuoy className="h-8 w-8" />}
                title="Nothing here yet"
                hint={isManager ? 'Requests you claim will appear here.' : 'Requests you create will appear here.'}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {mine.map((r) => (
                <Card key={r.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{r.topic}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {r.status === 'claimed'
                          ? isManager
                            ? `Helping ${r.requester_name || 'a student'}`
                            : `Being helped by ${r.claimed_by_name || 'a helper'}`
                          : `Closed ${timeAgo(r.closed_at)}`}
                        {r.status === 'claimed' && ` · started ${timeAgo(r.claimed_at)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                      {r.status === 'claimed' && r.room_id && (
                        <Button size="sm" variant="outlineAccent" onClick={() => navigate('/chat/' + r.room_id)}>
                          Open room
                        </Button>
                      )}
                      {r.status === 'claimed' && (
                        <Button size="sm" variant="ghost" onClick={() => close(r.id)}>
                          Close
                        </Button>
                      )}
                      {r.status === 'closed' && (
                        <span className="rounded-full bg-border/60 px-2 py-0.5 text-[11px] font-medium text-muted">
                          Closed
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={openForm}
        onClose={() => setOpenForm(false)}
        title="Request help"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpenForm(false)}>
              Cancel
            </Button>
            <Button onClick={createRequest} loading={submitting} disabled={!topic.trim()}>
              <Send className="h-4 w-4" /> Send request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="What do you need help with?">
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Database connection keeps failing"
              autoFocus
            />
          </Field>
          <Field label="Details (optional)">
            <Textarea
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              rows={4}
              placeholder="Describe the error, what you tried, and where you are stuck."
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
