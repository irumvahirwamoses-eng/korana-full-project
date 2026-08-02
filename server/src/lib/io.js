let _io = null;

function setIO(io) {
  _io = io;
}

function getIO() {
  return _io;
}

function emitToUser(userId, event, data) {
  if (!_io) return;
  for (const sock of _io.sockets.sockets.values()) {
    if (sock.user && sock.user.id === userId) sock.emit(event, data);
  }
}

module.exports = { setIO, getIO, emitToUser };
