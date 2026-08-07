import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Hash,
  MessageSquare,
  Send,
  Code2,
  Paperclip,
  File as FileIcon,
  Download,
  Copy,
  Check,
  ArrowLeft,
  Loader2,
  PackageOpen,
  Users,
  Bot,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api, uploadFile } from '../lib/api';
import { getSocket } from '../lib/socket';
import { makeZip, humanFileList } from '../lib/upload';
import { Avatar, Button, EmptyState, cn } from '../components/ui';
import AiPanel from '../components/AiPanel';
import { formatTime, formatBytes } from '../lib/format';

export default function Chat() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { markRoomRead, setActiveRoom, unread } = useData();
  const toast = useToast();

  const [rooms, setRooms] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [codeMode, setCodeMode] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [mobileChat, setMobileChat] = useState(false);
  const [readers, setReaders] = useState([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiCode, setAiCode] = useState('');
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const endRef = useRef(null);
  const firstIdRef = useRef(null);
  const messagesRef = useRef([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    api.get('/rooms').then((d) => setRooms(d.rooms)).catch(() => {});
  }, []);

  useEffect(() => {
    if (roomId) setMobileChat(true);
  }, [roomId]);

  useEffect(() => {
    const socket = getSocket();
    const onChatMessage = (msg) => {
      if (!activeRoomRef.current) return;
      if (String(msg.room_id) !== String(activeRoomRef.current)) return;
      setMessages((prev) => {
        if (prev.some((m) => String(m.id) === String(msg.id))) return prev;
        return [...prev, msg];
      });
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
    socket.on('chat:message', onChatMessage);
    socket.on('chat:seen', onChatSeen);
    return () => {
      socket.off('chat:message', onChatMessage);
      socket.off('chat:seen', onChatSeen);
    };
  }, [markRoomRead]);

  const activeRoom = useMemo(
    () => rooms.find((r) => String(r.id) === String(roomId)) || null,
    [rooms, roomId]
  );
  const activeRoomRef = useRef(activeRoom?.id ?? null);
  useEffect(() => {
    activeRoomRef.current = activeRoom?.id ?? null;
  }, [activeRoom?.id]);

  useEffect(() => {
    setActiveRoom(activeRoom ? activeRoom.id : null);
    return () => setActiveRoom(null);
  }, [activeRoom, setActiveRoom]);

  useEffect(() => {
    if (activeRoom) {
      markRoomRead(activeRoom.id);
    }
  }, [activeRoom, messages.length, markRoomRead]);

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
  }, [messages.length]);

  const loadMore = async () => {
    if (!activeRoom || loadingMore || !hasMore) return;
    setLoadingMore(true);
    await loadMessages(activeRoom, firstIdRef.current);
    setLoadingMore(false);
  };

  const send = () => {
    const body = text.trim();
    if (!body || !activeRoom) return;
    const socket = getSocket();
    socket.emit('chat:send', { roomId: activeRoom.id, kind: codeMode ? 'code' : 'text', body }, (ack) => {
      if (ack && ack.error) toast.push(ack.error, 'error');
      else if (ack && ack.message) {
        setMessages((prev) => (prev.some((m) => String(m.id) === String(ack.message.id)) ? prev : [...prev, ack.message]));
        socket.emit('chat:read', { roomId: activeRoom.id });
      }
    });
    setText('');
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
    try {
      setUploading(1);
      await uploadFile('/files', fd, (p) => setUploading(p));
      toast.push('File sent to the room.', 'success');
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setUploading(0);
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
  };

  const globalRoom = rooms.find((r) => r.type === 'global');
  const helpRooms = rooms.filter((r) => r.type === 'help');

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

          {rooms.length === 0 && (
            <div className="p-4">
              <EmptyState
                icon={<MessageSquare className="h-8 w-8" />}
                title="No rooms yet"
                hint="The class room appears as soon as you're connected."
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
              icon={<PackageOpen className="h-10 w-10" />}
              title="Select a room"
              hint="Pick a conversation from the list to start chatting."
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
                <p className="text-[11px] text-muted">{activeRoom.type === 'global' ? 'Whole class' : activeRoom.peer_name}</p>
              </div>
              <span
                className={cn(
                  'ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium',
                  activeRoom.type === 'help'
                    ? 'bg-warning/10 text-warning'
                    : 'bg-helper/10 text-helper'
                )}
              >
                {activeRoom.type === 'help' ? 'Private help' : 'Class room'}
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
              {loading && <LoadingMessages />}

              {!loading && messages.length === 0 && (
                <EmptyState
                  icon={<MessageSquare className="h-8 w-8" />}
                  title="No messages yet"
                  hint="Say hello, or share your project folder with the drop-down attachment button."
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
                  seenBy={
                    m.sender_id === user?.id
                      ? readers.filter((r) => String(r.user_id) !== String(user?.id))
                      : []
                  }
                />
              ))}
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

            <div className="border-t bg-surface p-3">
              <div className="flex items-end gap-2">
                <div className="flex shrink-0 flex-col gap-1">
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
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') send();
                    }}
                    placeholder="Paste code here… Ctrl+Enter to send"
                    rows={4}
                    className="flex-1 resize-none rounded-lg border border-border-strong bg-surface-2 p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                ) : (
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
                    placeholder={activeRoom.type === 'help' ? 'Type a message…' : 'Message the whole class…'}
                    className="h-10 flex-1 rounded-lg border border-border-strong bg-surface-2 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                  />
                )}

                <Button onClick={send} disabled={!text.trim()} size={text ? 'icon' : 'icon'}>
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
                Tip: use the paperclip to attach a file, or a whole project folder (it is zipped automatically).
              </p>
            </div>
          </>
        )}
      </div>

      <AiPanel open={aiOpen} onClose={() => setAiOpen(false)} initialCode={aiCode} />
    </div>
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
          room.type === 'global' ? 'bg-accent-soft text-accent' : 'bg-admin/10 text-admin'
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

function MessageBubble({ m, mine, onDownload, onAskAi, seenBy = [] }) {
  const [copied, setCopied] = useState(false);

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

  return (
    <div className={cn('flex gap-2.5', mine ? 'flex-row-reverse' : '')}>
      {!mine && <Avatar name={m.sender_name} role={m.sender_role} size="sm" className="mt-1" />}
      <div className={cn('max-w-[82%] sm:max-w-[70%]', mine ? 'items-end' : '')}>
        {!mine && (
          <p className="mb-1 px-1 text-[11px] font-medium text-muted">{m.sender_name}</p>
        )}
        <div
          className={cn(
            'rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
            mine ? 'rounded-tr-sm bg-accent text-accent-contrast' : 'rounded-tl-sm border bg-surface shadow-soft text-ink'
          )}
        >
          {m.kind === 'code' && (
            <div className="relative">
              <div className="absolute right-2 top-2 flex gap-1">
                <button
                  onClick={onAskAi}
                  title="Ask Korana AI about this code"
                  className={cn(
                    'rounded-md p-1 transition',
                    mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2'
                  )}
                >
                  <Bot className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={copyCode}
                  title="Copy code"
                  className={cn(
                    'rounded-md p-1 transition',
                    mine ? 'text-accent-contrast/70 hover:bg-white/20' : 'text-muted hover:bg-surface-2'
                  )}
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-helper" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-ink/90 p-3 pr-16 font-mono text-xs text-[#e2e8f0]">
                {m.body}
              </pre>
            </div>
          )}

          {m.kind === 'file' && (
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

          {m.kind === 'text' && <span className="whitespace-pre-wrap break-words">{m.body}</span>}
        </div>
        <p className={cn('mt-1 flex items-center gap-1 px-1 text-[10px]', mine ? 'justify-end text-right' : 'text-muted')}>
          <span className="text-muted">{formatTime(m.created_at)}</span>
          {mine && (
            <span className={cn('font-medium', seenCount > 0 ? 'text-helper' : 'text-muted/70')}>
              {seenCount > 0 ? (seenCount > 1 ? `Seen by ${seenCount}` : 'Seen') : 'Sent'}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function LoadingMessages() {
  return (
    <div className="flex items-center justify-center py-10 text-muted">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  );
}
