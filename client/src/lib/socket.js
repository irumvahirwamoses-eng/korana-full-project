import { io } from 'socket.io-client';
import { getToken } from './api';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io('/', { autoConnect: false });
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  const token = getToken();
  if (!token) return s;
  s.auth = { token };
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket) socket.disconnect();
}
