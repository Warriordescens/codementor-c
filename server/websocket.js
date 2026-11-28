import { Server } from 'socket.io';
import { authenticateSocketToken } from './middleware/auth.js';

let ioInstance = null;

export function initWebsocket(httpServer) {
  const allowedOrigin = process.env.CLIENT_URL || true;
  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization ||
        socket.handshake.query?.token ||
        '';
      const user = await authenticateSocketToken(token);
      if (!user) {
        return next(new Error('Unauthorized socket connection'));
      }
      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error(`Socket auth error: ${err.message}`));
    }
  });

  ioInstance.on('connection', (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);
    socket.join(`role:${user.role}`);
    if (user.role === 'teacher' || user.role === 'admin') {
      socket.join('teachers');
    }

    socket.emit('connected:ack', {
      userId: user.id,
      role: user.role,
      connectedAt: new Date().toISOString(),
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitSubmission(payload) {
  if (!ioInstance) return;
  ioInstance.to('teachers').emit('submission:new', payload);
  if (payload?.userId) {
    ioInstance.to(`user:${payload.userId}`).emit('submission:new', payload);
  }
}

export function emitAnalytics(payload) {
  if (!ioInstance) return;
  ioInstance.to('teachers').emit('analytics:updated', payload);
  if (payload?.userId) {
    ioInstance.to(`user:${payload.userId}`).emit('analytics:updated', payload);
  }
}

export function emitChat(chatMessage) {
  if (!ioInstance || !chatMessage) return;
  ioInstance.to('teachers').emit('chat:new', chatMessage);
  if (chatMessage.userId) {
    ioInstance.to(`user:${chatMessage.userId}`).emit('chat:new', chatMessage);
  }
}

export function emitPedagogy(payload) {
  if (!ioInstance || !payload) return;
  if (payload.target === 'global') {
    ioInstance.emit('pedagogy:updated', payload);
  } else {
    ioInstance.to('teachers').emit('pedagogy:updated', payload);
    if (payload.userId) {
      ioInstance.to(`user:${payload.userId}`).emit('pedagogy:updated', payload);
    }
  }
}
