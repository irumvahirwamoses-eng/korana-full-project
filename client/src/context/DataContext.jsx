import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { api } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';

const DataContext = createContext(null);

export function useData() {
  return useContext(DataContext);
}

const UNREAD_KEY = 'korana.unread';

function loadUnread(userId) {
  try {
    return JSON.parse(localStorage.getItem(UNREAD_KEY + '.' + userId)) || {};
  } catch {
    return {};
  }
}

export function DataProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [onlineIds, setOnlineIds] = useState(new Set());
  const [users, setUsers] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [requests, setRequests] = useState([]);
  const [panics, setPanics] = useState([]);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState({});
  const activeRoomRef = useRef(null);

  useEffect(() => {
    setUnread(user ? loadUnread(user.id) : {});
  }, [user?.id]);

  const persistUnread = useCallback(
    (next) => {
      setUnread(next);
      if (user) localStorage.setItem(UNREAD_KEY + '.' + user.id, JSON.stringify(next));
    },
    [user]
  );

  const markRoomRead = useCallback(
    (roomId) => {
      if (!roomId) return;
      persistUnread((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
    },
    [persistUnread]
  );

  const bumpRoomUnread = useCallback(
    (roomId) => {
      if (!roomId) return;
      persistUnread((prev) => ({ ...prev, [roomId]: (prev[roomId] || 0) + 1 }));
    },
    [persistUnread]
  );

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setOnlineIds(new Set());
      setConnected(false);
      return;
    }

    let cancelled = false;

    async function loadInitial() {
      try {
        const [ann, reqs, status] = await Promise.all([
          api.get('/announcements'),
          api.get('/help/requests?status=all'),
          api.get('/users/status'),
        ]);
        if (cancelled) return;
        setAnnouncements(ann.announcements);
        setRequests(reqs.requests);
        setUsers(status.users);
      } catch {
        /* ignore */
      }
    }
    loadInitial();

    const socket = connectSocket();

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    const onPresenceInit = (data) => setOnlineIds(new Set(data.online || []));
    const onPresenceUpdate = (data) => {
      if (data.online) setOnlineIds(new Set(data.online));
      else if (data.userId && data.status) {
        setUsers((prev) => prev.map((u) => (u.id === data.userId ? { ...u, status: data.status } : u)));
      }
    };

    const onAnnouncement = (row) => setAnnouncements((prev) => [row, ...prev.filter((a) => a.id !== row.id)]);
    const onHelpNew = (row) => {
      setRequests((prev) => [row, ...prev.filter((r) => r.id !== row.id)]);
      if (row.requester_id !== user.id) toast.push(`New help request: "${row.topic}"`, 'info');
    };
    const onHelpUpdated = (row) =>
      setRequests((prev) => prev.map((r) => (r.id === row.id ? row : r)));
    const onHelpRemoved = (id) => setRequests((prev) => prev.filter((r) => r.id !== id));

    const onChatMessage = (msg) => {
      const isActive = activeRoomRef.current && String(msg.room_id) === String(activeRoomRef.current);
      if (!isActive) {
        bumpRoomUnread(msg.room_id);
        const sender = msg.sender_name || 'Someone';
        const preview =
          msg.kind === 'file'
            ? msg.file_name || 'sent a file'
            : msg.kind === 'code'
              ? 'sent code'
              : (msg.body || '').slice(0, 80);
        toast.push(`${sender}: ${preview}`, 'info', 5000);
      }
    };

    const onPanic = (p) => {
      setPanics((prev) => [...prev.slice(-4), p]);
      toast.push(`${p.fromName} pressed the panic button`, 'warning', 6000);
    };

    const onProject = (p) => {
      if (p.uploaded_by !== user.id) {
        toast.push(`New project uploaded: "${p.title}"`, 'success');
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence:init', onPresenceInit);
    socket.on('presence:update', onPresenceUpdate);
    socket.on('announcement:new', onAnnouncement);
    socket.on('help:new', onHelpNew);
    socket.on('help:updated', onHelpUpdated);
    socket.on('help:removed', onHelpRemoved);
    socket.on('chat:message', onChatMessage);
    socket.on('panic', onPanic);
    socket.on('project:uploaded', onProject);

    return () => {
      cancelled = true;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence:init', onPresenceInit);
      socket.off('presence:update', onPresenceUpdate);
      socket.off('announcement:new', onAnnouncement);
      socket.off('help:new', onHelpNew);
      socket.off('help:updated', onHelpUpdated);
      socket.off('help:removed', onHelpRemoved);
      socket.off('chat:message', onChatMessage);
      socket.off('panic', onPanic);
      socket.off('project:uploaded', onProject);
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const refreshUsers = useCallback(async () => {
    try {
      const res = await api.get('/users/status');
      setUsers(res.users);
    } catch {
      /* ignore */
    }
  }, []);

  const setActiveRoom = useCallback((roomId) => {
    activeRoomRef.current = roomId;
  }, []);

  const value = useMemo(
    () => ({
      onlineIds,
      users,
      announcements,
      requests,
      panics,
      connected,
      unread,
      setActiveRoom,
      markRoomRead,
      refreshUsers,
      dismissPanic: (at) => setPanics((prev) => prev.filter((p) => p.at !== at)),
    }),
    [onlineIds, users, announcements, requests, panics, connected, unread, setActiveRoom, markRoomRead, refreshUsers]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
