import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MessageSquare,
  Users,
  Hash,
  Paperclip,
  Code2,
  Send,
  ArrowLeft,
  Bot,
  Copy,
  Check,
  Download,
  File as FileIcon,
  Loader2,
  Mic,
  Square,
  Reply as ReplyIcon,
  Pencil,
  Trash2,
  X,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api, uploadFile } from '../lib/api';
import { getSocket } from '../lib/socket';
import { makeZip, humanFileList } from '../lib/upload';
import { formatBytes, formatTime } from '../lib/format';
import { Avatar, Button, EmptyState, Spinner, cn } from '../components/ui';
import AiPanel from '../components/AiPanel';

const ROLE_COLORS = { admin: 'text-admin', helper: 'text-helper', student: 'text-student' };

function emojiFor(name) {
  return String(name || '?').trim().slice(0, 1).toUpperCase() || '?';
}

export default function Chat() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { markRoomRead, setActiveRoom, unread, users, onlineIds, refreshUsers } = useData();
  const toast = useToast();

  const [rooms, setRooms] = useState([]);
  const [messages, setMessages] = useState([]);
  const [readers, setReaders] = useState([]);
  const [text, setText] = useState('');
  const [codeMode, setCodeMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiCode, setAiCode] = useState('');
  const [mobileChat, setMobileChat] = useState(false);

  // new message features
  const [replyingTo, setReplyingTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [classmates, setClassmates] = useState([]);
  const [classFilter, setClassFilter] = useState('all');
  const [dmBusy, setDmBusy] = useState(null);
  const [typingUsers, setTypingUsers] = useState([]);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const micRef = useRef(null);
  const endRef = useRef(null);
  const firstIdRef = useRef(0);
  const activeRoomRef = useRef(null);
  const typingTimerRef = useRef(null);
  const textRef = useRef(text);
  textRef.current = text;

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    api
      .get('/rooms')
      .then((d) => setRooms(d.rooms || []))
      .catch(() => {});
  }, []);

  // classmates
  useEffect(() => {
    refreshUsers();
    (async () => {
      try {
        const d = await api.get('/users');
        setClassmates(d.users || []);
      } catch {
        /* ignore */
      }
    })();
  }, [refreshUsers]);

  useEffect(() => {
    if (roomId) setMobileChat(true);
  }, [roomId]);

  const activeRoom = useMemo(
    () => rooms.find((r) => String(r.id) === String(roomId)) || null,
    [rooms, roomId]
  );
  const activeRoomRef2 = useRef(activeRoom?.id ?? null);
  useEffect(() => {
    activeRoomRef.current = activeRoom?.id ?? null;
    activeRoomRef2.current = activeRoom?.id ?? null;
  }, [activeRoom?.id]);

  useEffect(() => {
    setActiveRoom(activeRoom ? activeRoom.id : null);
    return () => setActiveRoom(null);
  }, [activeRoom, setActiveRoom]);

  const loadMessages = useCallback(async (room, before = 0) => {
    if (!room) return;
    try {
      const res = await api.get(`/rooms/${room.id}/messages?limit=60${before ? `&before=${before}` : ''}`);
      setMessages((prev) => (before ? [...res.messages, ...prev] : res.messages));
      if (!before) setReaders(res.readers || []);
      if (res.messages.length > 0) firstIdRef.current = res.messages[0].id;
      setHasMore(res.messages.length === 60);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  }, [toast]);

  useEffect(() => {
    setMessages([]);
    setReaders([]);
    setLoading(true);
    if (activeRoom) {
      loadMessages(activeRoom).finally(() => setLoading(false));
      getSocket().emit('chat:read', { roomId: activeRoom.id });
    } else {
      setLoading(false);
    }
  }, [activeRoom?.id, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingUsers.length]);

  const loadMore = async () => {
    if (!activeRoom || loadingMore || !hasMore) return;
    setLoadingMore(true);
    await loadMessages(activeRoom, firstIdRef.current);
    setLoadingMore(false);
  };

  const updateMessage = (msg) => {
    setMessages((prev) =>
      prev.some((m) => String(m.id) === String(msg.id)) ? prev.map((m) => (String(m.id) === String(msg.id) ? msg : m)) : [...prev, msg]
    );
  };

  const socket = getSocket();
  useEffect(() => {
    const onChatMessage = (msg) => {
      if (!activeRoomRef.current) return;
      if (String(msg.room_id) !== String(activeRoomRef.current)) return;
      updateMessage(msg);
      markRoomRead(activeRoomRef.current);
      socket.emit('chat:read', { roomId: activeRoomRef.current });
    };
    const onChatSeen = (data) => {
      if (String(data.roomId) !== String(activeRoomRef.current)) return;
      setReaders((prev) => {
        const next = prev.filter((r) => String(r.user_id) !== String(data.userId));
        return [...next, { user_id: data.userId, last_read_id: data.lastReadId }];
      });
    };
    const onChatEdit = (msg) => {
      if (String(msg.room_id) !== String(activeRoomRef.current)) return;
      setMessages((prev) => prev.map((m) => (String(m.id) === String(msg.id) ? msg : m)));
    };
    const onChatDelete = (data) => {
      if (String(data.room_id) !== String(activeRoomRef.current)) return;
      setMessages((prev) => prev.filter((m) => String(m.id) !== String(data.id)));
    };
    const onTyping = (data) => {
      if (!activeRoomRef.current) return;
      if (String(data.roomId) !== String(activeRoomRef.current)) return;
      if (String(data.userId) === String(user?.id)) return;
      setTypingUsers((prev) => {
        if (prev.some((t) => t.userId === data.userId)) return prev;
        return [...prev, { userId: data.userId, fullName: data.fullName }];
      });
      setTimeout(() => {
        setTypingUsers((prev) => prev.filter((t) => t.userId !== data.userId));
      }, 2500);
    };

    socket.on('chat:message', onChatMessage);
    socket.on('chat:seen', onChatSeen);
    socket.on('chat:edit', onChatEdit);
    socket.on('chat:delete', onChatDelete);
    socket.on('chat:typing', onTyping);
    return () => {
      socket.off('chat:message', onChatMessage);
      socket.off('chat:seen', onChatSeen);
      socket.off('chat:edit', onChatEdit);
      socket.off('chat:delete', onChatDelete);
      socket.off('chat:typing', onTyping);
    };
  }, [socket, markRoomRead, user?.id]);

  const sendText = () => {
    const body = text.trim();
    if (!body || !activeRoom) return;
    if (editing) {
      socket.emit('chat:edit', { messageId: editing.id, body }, (ack) => {
        if (ack && ack.error) toast.push(ack.error, 'error');
        else {
          setEditing(null);
          setText('');
        }
      });
      setText('');
      return;
    }
    socket.emit(
      'chat:send',
      { roomId: activeRoom.id, kind: codeMode ? 'code' : 'text', body, replyToId: replyingTo?.id },
      (ack) => {
        if (ack && ack.error) toast.push(ack.error, 'error');
        else if (ack && ack.message) {
          updateMessage(ack.message);
          socket.emit('chat:read', { roomId: activeRoom.id });
        }
      }
    );
    setText('');
    setReplyingTo(null);
  };

  const notifyTyping = () => {
    if (!activeRoom) return;
    if (typingTimerRef.current) return;
    typingTimerRef.current = true;
    socket.emit('chat:typing', { roomId: activeRoom.id });
    setTimeout(() => {
      typingTimerRef.current = false;
    }, 2500);
  };

  const onInput = (e) => {
    setText(e.target.value);
    notifyTyping();
  };

  const onPickFiles = async (e, { folder } = {}) => {
    const list = folder ? Array.from(e.target.files) : e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length === 0) return;
    if (!activeRoom) return;

    let file;
    try {
      toast.push(`Preparing ${humanFileList(list)}…`, 'info', 2000);
      file = await makeZip(list);
    } catch {
      toast.push('Could not zip the folder.', 'error');
      return;
    }
    if (!file) return;

    const fd = new FormData();
    fd.append('file', file);
    fd.append('roomId', String(activeRoom.id));
    if (replyingTo) fd.append('replyToId', String(replyingTo.id));
    try {
      setUploading(1);
      await uploadFile('/files', fd, (p) => setUploading(p));
      setReplyingTo(null);
      toast.push('File sent to the room.', 'success');
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setUploading(0);
    }
  };

  const sendVoice = async (blob) => {
    if (!activeRoom || !blob) return;
    setVoiceBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' }));
      fd.append('kind', 'voice');
      fd.append('roomId', String(activeRoom.id));
      if (replyingTo) fd.append('replyToId', String(replyingTo.id));
      await uploadFile('/files', fd);
      setReplyingTo(null);
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setVoiceBusy(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      micRef.current?.stream?.getTracks().forEach((t) => t.stop());
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micRef.current = { stream };
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        sendVoice(blob);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
      };
      rec.start();
      micRef.current.record = rec;
      setRecording(true);
      toast.push('Recording… tap the mic again to stop.', 'info', 3000);
    } catch {
      toast.push('Microphone not available.', 'error');
    }
  };

  const downloadFile = async (fileId, name) => {
    try {
      const res = await api.get(`/files/${fileId}/download`);
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.name || name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const openRoom = (room) => {
    navigate('/chat/' + room.id);
    setMobileChat(true);
    markRoomRead(room.id);
    setReplyingTo(null);
    setEditing(null);
  };

  const startDm = async (peerId) => {
    if (!peerId) return;
    setDmBusy(peerId);
    try {
      const d = await api.post('/rooms/dm', { userId: peerId });
      if (!d.room) throw new Error(d.error || 'Could not open a direct chat.');
      const peer = classmates.find((c) => String(c.id) === String(peerId));
      setRooms((prev) => {
        if (prev.some((r) => String(r.id) === String(d.room.id))) return prev.map((r) => (String(r.id) === String(d.room.id) ? { ...r, peer_name: peer?.full_name || d.room.name, peer_id: peerId } : r));
        const room = { ...d.room, peer_id: peerId, peer_name: peer?.full_name || d.room.name };
        return [...prev, room];
      });
      navigate('/chat/' + d.room.id);
      setMobileChat(true);
    } catch (e) {
      toast.push(e.message || 'Could not open a direct chat.', 'error');
    } finally {
      setDmBusy(null);
    }
  };

  const deleteMessageLocal = (id) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    socket.emit('chat:delete', { messageId: id }, (ack) => {
      if (ack && ack.error) toast.push(ack.error, 'error');
      else setMessages((prev) => prev.filter((m) => String(m.id) !== String(id)));
    });
  };

  const globalRoom = rooms.find((r) => r.type === 'global');
  const helpRooms = rooms.filter((r) => r.type === 'help');
  const dmRooms = rooms.filter((r) => r.type === 'dm');

  const filteredClassmates = classmates.filter((c) => {
    if (classFilter === 'online' && !onlineIds.has(c.id)) return false;
    if (classFilter === 'helpers' && c.base_role !== 'helper' && c.base_role !== 'admin') return false;
    return true;
  });

  return (
    <div className="-mx-3 -my-5 flex h-[calc(100dvh-7.5rem)] sm:-mx-6 lg:h-[calc(100dvh-3.5rem)]">
      {/* Room list */}
      <div
        className={cn(
          'w-full flex-col border-r bg-surface md:flex md:w-72 lg:w-80',
          mobileChat && activeRoom ? 'hidden md:flex' : 'flex'
        )}
      >
        <div className="border-b px-4 py-3">
          <p className="text-sm font-semibold text-ink">Rooms</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {globalRoom && (
            <RoomRow
              room={{ ...globalRoom, label: 'Class Room', subtitle: 'Whole class' }}
              active={activeRoom?.id === globalRoom.id}
              unread={unread[globalRoom.id]}
              onClick={() => openRoom(globalRoom)}
            />
          )}

          {dmRooms.length > 0 && (
            <div className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Direct messages
            </div>
          )}
          {dmRooms.map((r) => (
            <RoomRow
              key={r.id}
              room={{ ...r, label: r.peer_name || 'Direct message', subtitle: 'Direct message' }}
              active={activeRoom?.id === r.id}
              unread={unread[r.id]}
              onClick={() => openRoom(r)}
            />
          ))}

          {helpRooms.length > 0 && (
            <div className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Help sessions
            </div>
          )}
          {helpRooms.map((r) => (
            <RoomRow
              key={r.id}
              room={{ ...r, label: r.name, subtitle: r.peer_name || 'Private help' }}
              active={activeRoom?.id === r.id}
              unread={unread[r.id]}
              onClick={() => openRoom(r)}
            />
          ))}

          {/* Classmates directory */}
          <div className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Classmates
          </div>
          <div className="mb-1 flex gap-1 px-4 pb-1">
            {[
              { v: 'all', l: 'All' },
              { v: 'online', l: 'In lab' },
              { v: 'helpers', l: 'Helpers' },
            ].map((o) => (
              <button
                key={o.v}
                onClick={() => setClassFilter(o.v)}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition',
                  classFilter === o.v ? 'bg-accent text-accent-contrast' : 'bg-surface-2 text-muted hover:text-ink'
                )}
              >
                {o.l}
              </button>
            ))}
          </div>
          <div className="max-h-56 overflow-y-auto pb-2">
            {filteredClassmates.map((c) => {
              const isOnline = onlineIds.has(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => startDm(c.id)}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-surface-2"
                >
                  <MiniAvatar name={c.full_name} role={c.base_role} online={isOnline} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{c.full_name}</span>
                    <span className={cn('block text-[11px] capitalize', isOnline ? 'text-helper' : 'text-muted/60')}>
                      {isOnline ? 'Online' : 'Offline'} · {c.base_role}
                    </span>
                  </span>
                  {dmBusy === c.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />}
                </button>
              );
            })}
            {filteredClassmates.length === 0 && (
              <p className="px-4 py-3 text-[11px] text-muted">Nobody matches this filter.</p>
            )}
          </div>

          {rooms.length === 0 && (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="h-8 w-8" />}
                title="No rooms yet"
                hint="The class room appears as soon as you're connected. Pick a classmate to start a direct chat."
              />
            </div>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className={cn('min-w-0 flex-1 flex-col bg-canvas', mobileChat || activeRoom ? 'flex' : 'hidden md:flex')}>
        {!activeRoom ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<MessageSquare className="h-10 w-10" />}
              title={classmates.length > 0 ? 'Start a conversation' : 'Select a room'}
              hint={
                classmates.length > 0
                  ? 'Pick a classmate from the list on the left to send them a direct message, or open a room.'
                  : 'Pick a conversation from the list to start chatting.'
              }
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b bg-surface px-4 py-3">
              <button
                onClick={() => setMobileChat(false)}
                className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink md:hidden"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
                {activeRoom.type === 'global' ? <Users className="h-4 w-4" /> : <Hash className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{activeRoom.name || 'Class Room'}</p>
                <p className="flex items-center gap-1 text-[11px] text-muted">
                  {activeRoom.type === 'global' ? (
                    <span className="inline-flex items-center gap-1">Whole class <Wifi className="h-3 w-3 text-helper" /></span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      {activeRoom.peer_name || 'Direct message'}
                      <WifiOff className="h-3 w-3 text-muted" />
                    </span>
                  )}
                </p>
              </div>
              <span
                className={cn(
                  'ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium',
                  activeRoom.type === 'help'
                    ? 'bg-warning/10 text-warning'
                    : activeRoom.type === 'dm'
                      ? 'bg-accent/10 text-accent'
                      : 'bg-helper/10 text-helper'
                )}
              >
                {activeRoom.type === 'help' ? 'Private help' : activeRoom.type === 'dm' ? 'Direct message' : 'Class room'}
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {hasMore && (
                <div className="flex justify-center">
                  <Button variant="ghost" size="sm" onClick={loadMore} loading={loadingMore}>
                    {loadingMore ? 'Loading…' : 'Load earlier messages'}
                  </Button>
                </div>
              )}
              {loading && (
                <div className="flex items-center justify-center py-10 text-muted">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}

              {!loading && messages.length === 0 && (
                <EmptyState
                  icon={<MessageSquare className="h-8 w-8" />}
                  title="No messages yet"
                  hint={activeRoom.type === 'dm' ? 'Say hello to start the conversation.' : 'Say hello, share your project folder, or record a voice note.'}
                />
              )}

              {messages.map((m) => (
                <MessageBubble
                  key={m.id}
                  m={m}
                  mine={m.sender_id === user?.id}
                  onDownload={() => downloadFile(m.file_id, m.file_name)}
                  onAskAi={() => {
                    setAiCode(m.kind === 'code' ? m.body : '');
                    setAiOpen(true);
                  }}
                  onReply={() => {
                    setEditing(null);
                    setReplyingTo(m);
                  }}
                  onEdit={() => {
                    setReplyingTo(null);
                    setEditing(m);
                    setText(m.kind === 'code' || m.kind === 'text' ? m.body : '');
                  }}
                  onDelete={() => deleteMessageLocal(m.id)}
                  seenBy={
                    m.sender_id === user?.id
                      ? readers.filter((r) => String(r.user_id) !== String(user?.id))
                      : []
                  }
                />
              ))}

              {typingUsers.length > 0 && (
                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <span className="flex gap-0.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:240ms]" />
                  </span>
                  {typingUsers.map((t) => t.fullName).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing…
                </div>
              )}
              <div ref={endRef} />
            </div>

            {uploading > 0 && (
              <div className="mx-4 mb-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-border">
                  <div className="h-full bg-accent transition-all" style={{ width: uploading + '%' }} />
                </div>
                <p className="mt-1 text-[11px] text-muted">Uploading… {uploading}%</p>
              </div>
            )}

            {/* Composer */}
            <div className="border-t bg-surface p-3">
              {replyingTo && (
                <ReplyBar m={replyingTo} onCancel={() => setReplyingTo(null)} />
              )}
              {editing && (
                <div className="mb-2 flex items-center justify-between rounded-lg border border-warning/30 bg-warning/10 px-3 py-2">
                  <span className="flex items-center gap-2 text-xs text-warning">
                    <Pencil className="h-3.5 w-3.5" /> Editing message
                  </span>
                  <button onClick={() => setEditing(null)} className="text-warning/70 hover:text-warning">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    onClick={toggleRecording}
                    title={recording ? 'Stop recording' : 'Record a voice note'}
                    className={cn(
                      'rounded-lg p-2 transition',
                      recording ? 'bg-danger/15 text-danger' : 'text-muted hover:bg-surface-2 hover:text-ink'
                    )}
                  >
                    {recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                  <button
                    onClick={() => {
                      setAiCode('');
                      setAiOpen(true);
                    }}
                    title="Ask Korana AI"
                    className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
                  >
                    <Bot className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => setCodeMode((v) => !v)}
                    title="Toggle code mode"
                    className={cn(
                      'rounded-lg p-2 transition',
                      codeMode ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'
                    )}
                  >
                    <Code2 className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    title="Send a file"
                    className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>
                </div>

                {codeMode ? (
                  <textarea
                    value={text}
                    onChange={onInput}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') sendText();
                    }}
                    placeholder="Paste code here… Ctrl+Enter to send"
                    rows={4}
                    className="flex-1 resize-none rounded-lg border border-border-strong bg-surface-2 p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                ) : (
                  <input
                    value={text}
                    onChange={onInput}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendText())}
                    placeholder={recording ? 'Recording voice note…' : activeRoom.type === 'dm' ? 'Message…' : activeRoom.type === 'help' ? 'Type a message…' : 'Message the whole class…'}
                    className="h-10 flex-1 rounded-lg border border-border-strong bg-surface-2 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                  />
                )}

                <Button onClick={sendText} disabled={!text.trim()} size="icon">
                  <Send className="h-4 w-4" />
                </Button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => onPickFiles(e)}
              />
              <input
                ref={folderInputRef}
                type="file"
                webkitdirectory=""
                multiple
                className="hidden"
                onChange={(e) => onPickFiles(e, { folder: true })}
              />
              <p className="mt-1.5 text-center text-[10px] text-muted">
                Tip: paperclip attaches a file or project folder, mic records a voice note, and Ctrl+Enter sends code.
              </p>
            </div>
          </>
        )}
      </div>

      <AiPanel open={aiOpen} onClose={() => setAiOpen(false)} initialCode={aiCode} />
    </div>
  );
}

function MiniAvatar({ name, role = 'student', online }) {
  return (
    <span className={cn('relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white', role === 'helper' ? 'bg-helper' : role === 'admin' ? 'bg-admin' : 'bg-student')}>
      {emojiFor(name)}
      <span
        className={cn(
          'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface',
          online ? 'bg-helper' : 'bg-muted/50'
        )}
      />
    </span>
  );
}

function RoomRow({ room, active, unread, onClick }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors',
        active ? 'bg-accent-soft/60' : 'hover:bg-surface-2'
      )}
    >
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          room.type === 'global' ? 'bg-accent-soft text-accent' : room.type === 'dm' ? 'bg-helper/10 text-helper' : 'bg-admin/10 text-admin'
        )}
      >
        {room.type === 'global' ? <Users className="h-4 w-4" /> : <Hash className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{room.label}</p>
        <p className="truncate text-[11px] text-muted">{room.subtitle}</p>
      </div>
      {!!unread && unread > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-contrast">
          {unread}
        </span>
      )}
    </button>
  );
}

function ReplyText({ m }) {
  if (m.deleted_at) return <em className="not-italic text-muted">This message was deleted</em>;
  if (m.kind === 'file') return <span>: {m.file_name || 'a file'}</span>;
  if (m.kind === 'voice') return <span>: 🎙 voice note</span>;
  if (m.kind === 'code') return <code className="font-mono text-[11px]">{String(m.body || '').slice(0, 60)}</code>;
  return <span>{String(m.body || '').slice(0, 60)}</span>;
}

function ReplyBar({ m, onCancel }) {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-lg border bg-surface-2 px-3 py-2">
      <ReplyIcon className="h-4 w-4 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-medium text-accent">Replying to {m.sender_name || 'someone'}</p>
        <div className="truncate text-xs text-muted">
          <ReplyText m={m} />
        </div>
      </div>
      <button onClick={onCancel} className="text-muted hover:text-ink">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function VoicePlayer({ m, mine, onDownload }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get(`/files/${m.file_id}/download`);
        if (alive) setUrl(res.url);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      alive = false;
    };
  }, [m.file_id]);
  return (
    <div className="flex items-center gap-2">
      {url ? <audio controls preload="metadata" src={url} className="h-10 w-48 max-w-full" /> : <Spinner className="h-4 w-4" />}
      <button onClick={onDownload} className={cn('rounded-md p-1', mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2')} title="Download voice note">
        <Download className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function MessageBubble({ m, mine, onDownload, onAskAi, onReply, onEdit, onDelete, seenBy = [] }) {
  const [copied, setCopied] = useState(false);
  const [hover, setHover] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(m.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const seenCount = seenBy.filter((r) => Number(r.last_read_id || 0) >= Number(m.id)).length;
  const isDeleted = !!m.deleted_at;

  return (
    <div className={cn('flex gap-2.5', mine ? 'flex-row-reverse' : '')}>
      {!mine && <Avatar name={m.sender_name} role={m.sender_role} size="sm" className="mt-1" />}
      <div className={cn('max-w-[82%] sm:max-w-[70%]', mine ? 'items-end' : '')}>
        {!mine && (
          <p className="mb-1 px-1 text-[11px] font-medium text-muted">{m.sender_name}</p>
        )}
        <div
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className={cn(
            'rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
            mine ? 'rounded-tr-sm bg-accent text-accent-contrast' : 'rounded-tl-sm border bg-surface shadow-soft text-ink'
          )}
        >
          {/* reply preview */}
          {m.reply && (
            <div className={cn('mb-2 rounded-lg border-l-2 px-2.5 py-1.5 text-xs', mine ? 'border-white/40 bg-white/10' : 'border-accent bg-surface-2')}>
              <p className={cn('text-[11px] font-medium', mine ? 'text-accent-contrast/80' : 'text-accent')}>
                ↳ {m.reply.sender_name || 'someone'}
              </p>
              <p className={cn('truncate', mine ? 'text-accent-contrast/70' : 'text-muted')}>
                {ReplyTextView(m.reply)}
              </p>
            </div>
          )}

          {m.kind === 'code' && !isDeleted && (
            <div className="relative">
              <div className="absolute right-2 top-2 flex gap-1">
                <button
                  onClick={onAskAi}
                  title="Ask Korana AI about this code"
                  className={cn('rounded-md p-1 transition',
                    mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2')}
                >
                  <Bot className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={copyCode}
                  title="Copy code"
                  className={cn('rounded-md p-1 transition',
                    mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2')}
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-helper" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-ink/90 p-3 pr-16 font-mono text-xs text-[#e2e8f0]">
                {m.body}
              </pre>
            </div>
          )}

          {m.kind === 'file' && !isDeleted && (
            <button onClick={onDownload} className="flex items-center gap-3 text-left">
              <FileIcon className={cn('h-6 w-6 shrink-0', mine ? 'text-accent-contrast/80' : 'text-accent')} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{m.file_name}</span>
                <span className={cn('block text-[11px]', mine ? 'text-accent-contrast/70' : 'text-muted')}>
                  {formatBytes(m.file_size)}
                </span>
              </span>
              <Download className={cn('h-4 w-4 shrink-0', mine ? 'text-accent-contrast/70' : 'text-muted')} />
            </button>
          )}

          {m.kind === 'voice' && !isDeleted && <VoicePlayer m={m} mine={mine} onDownload={onDownload} />}

          {m.kind === 'text' && !isDeleted && <span className="whitespace-pre-wrap break-words">{m.body}</span>}

          {isDeleted && (
            <span className="flex items-center gap-2 text-sm italic opacity-60">
              <X className="h-4 w-4" /> This message was deleted
            </span>
          )}

          {/* hover actions */}
          {hover && !isDeleted && (
            <div className={cn('mt-2 flex gap-1 border-t pt-1.5', mine ? 'border-white/15 justify-end' : 'border-border')}>
              <ActionBtn mine={mine} title="Reply" onClick={onReply}><ReplyIcon className="h-3.5 w-3.5" /></ActionBtn>
              {mine && m.kind !== 'voice' ? (
                <ActionBtn mine={mine} title="Edit" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /></ActionBtn>
              ) : null}
              {mine ? (
                <ActionBtn mine={mine} title="Delete" onClick={onDelete} danger><Trash2 className="h-3.5 w-3.5" /></ActionBtn>
              ) : null}
            </div>
          )}
        </div>
        {/* footer */}
        {m.kind !== 'voice' && <p className={cn('mt-1 flex items-center gap-1 px-1 text-[10px]', mine ? 'justify-end text-right' : 'text-muted')}>
          <span className="text-muted">{formatTime(m.created_at)}</span>
          {m.edited_at && <span className="italic opacity-70">(edited)</span>}
          {mine && !isDeleted && (
            <span className={cn('font-medium', seenCount > 0 ? 'text-helper' : 'text-muted/70')}>
              {seenCount > 0 ? (seenCount > 1 ? `Seen by ${seenCount}` : 'Seen') : 'Sent'}
            </span>
          )}
        </p>}
      </div>
    </div>
  );
}

function ReplyTextView(r) {
  if (!r) return null;
  if (r.deleted_at) return <span>This message was deleted</span>;
  if (r.kind === 'file') return `Sent a file${r.file_name ? ': ' + r.file_name : ''}`;
  if (r.kind === 'voice') return '🎙 Voice note';
  if (r.kind === 'code') return '💻 Code block';
  return r.body || '';
}

function ActionBtn({ mine, title, onClick, danger, children }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={cn(
        'rounded-md p-1 transition',
        danger
          ? (mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-danger/80 hover:bg-danger/10 hover:text-danger')
          : (mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2 hover:text-ink')
      )}
    >
      {children}
    </button>
  );
}