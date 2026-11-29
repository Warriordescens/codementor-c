import { Server } from 'socket.io';
import { authenticateSocketToken } from './middleware/auth.js';
import { getDb } from './db/database.js';
import { logger } from './utils/logger.js';

let ioInstance = null;

/*
 * Salas:
 *  - user:<id>                 → un usuario concreto
 *  - classroom:<id>            → miembros de una clase (alumnos) y su profesorado
 *  - classroom:<id>:staff      → profesorado de esa clase (lo que ve el panel del profesor)
 *  - admins                    → administradores (ven todas las clases)
 * Así un profesor solo recibe la actividad de los alumnos de SUS clases.
 */

/** Mismo criterio de origen que la API REST (server/index.js). */
export function socketCorsOrigin() {
  const isProd = process.env.NODE_ENV === 'production';
  const configuredClientUrl = (process.env.CLIENT_URL || '').trim();
  return isProd
    ? configuredClientUrl || false
    : configuredClientUrl || ['http://localhost:5173', 'http://127.0.0.1:5173'];
}

async function classroomRoomsFor(user) {
  const db = getDb();
  if (user.role === 'admin') {
    const rows = await db.all('SELECT id FROM classrooms');
    return rows.flatMap((r) => [`classroom:${r.id}`, `classroom:${r.id}:staff`]);
  }
  if (user.role === 'teacher') {
    const rows = await db.all(
      `SELECT id FROM classrooms WHERE teacher_id = $1
       UNION SELECT classroom_id AS id FROM classroom_members WHERE user_id = $1`,
      [user.id]
    );
    return rows.flatMap((r) => [`classroom:${r.id}`, `classroom:${r.id}:staff`]);
  }
  const rows = await db.all('SELECT classroom_id FROM classroom_members WHERE user_id = $1', [user.id]);
  return rows.map((r) => `classroom:${r.classroom_id}`);
}

export function initWebsocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: socketCorsOrigin(),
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

  ioInstance.on('connection', async (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);
    socket.join(`role:${user.role}`);
    if (user.role === 'teacher' || user.role === 'admin') socket.join('teachers');
    if (user.role === 'admin') socket.join('admins');

    try {
      const rooms = await classroomRoomsFor(user);
      if (rooms.length) socket.join(rooms);
    } catch (err) {
      logger.warn('No se pudieron cargar las salas de clase del socket', { userId: user.id, error: err.message });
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

/**
 * Añade a un usuario (todas sus pestañas conectadas) a las salas de una clase, p. ej. al unirse
 * con código o al crearla, sin tener que reconectar.
 */
export function joinClassroomRoom(userId, classroomId, { staff = false } = {}) {
  if (!ioInstance || !userId || !classroomId) return;
  const rooms = [`classroom:${classroomId}`];
  if (staff) rooms.push(`classroom:${classroomId}:staff`);
  ioInstance.in(`user:${userId}`).socketsJoin(rooms);
  if (staff) ioInstance.in('admins').socketsJoin(rooms);
}

/**
 * Emite un evento sobre la actividad de un alumno a su profesorado (solo de sus clases),
 * a los admins y al propio alumno. Si no se puede saber su clase, cae al canal general de
 * profesores para no perder el evento.
 */
function emitToStudentStaff(event, payload, userId) {
  if (!ioInstance) return;
  const io = ioInstance;
  const fallback = () => {
    io.to('teachers').emit(event, payload);
    if (userId) io.to(`user:${userId}`).emit(event, payload);
  };
  if (!userId) {
    fallback();
    return;
  }
  const explicit = payload?.classroomId ? [Number(payload.classroomId)] : null;
  const roomsPromise = explicit
    ? Promise.resolve(explicit)
    : getDb()
        .all('SELECT classroom_id FROM classroom_members WHERE user_id = $1', [userId])
        .then((rows) => rows.map((r) => Number(r.classroom_id)));
  roomsPromise
    .then((classroomIds) => {
      if (!classroomIds.length) return fallback();
      const rooms = [...classroomIds.map((id) => `classroom:${id}:staff`), 'admins', `user:${userId}`];
      io.to(rooms).emit(event, payload);
      return undefined;
    })
    .catch(fallback);
}

export function emitSubmission(payload) {
  emitToStudentStaff('submission:new', payload, payload?.userId);
}

export function emitAnalytics(payload) {
  emitToStudentStaff('analytics:updated', payload, payload?.userId);
}

export function emitChat(chatMessage) {
  if (!chatMessage) return;
  emitToStudentStaff('chat:new', chatMessage, chatMessage.userId);
}

export function emitPedagogy(payload) {
  if (!ioInstance || !payload) return;
  if (payload.target === 'global') {
    ioInstance.emit('pedagogy:updated', payload);
  } else {
    emitToStudentStaff('pedagogy:updated', payload, payload.userId);
  }
}

export function emitDirectMessage(message) {
  if (!ioInstance || !message) return;
  ioInstance.to(`user:${message.recipientId}`).emit('dm:new', message);
  ioInstance.to(`user:${message.senderId}`).emit('dm:new', message);
}

export function emitDirectMessageUpdated(message) {
  if (!ioInstance || !message) return;
  ioInstance.to(`user:${message.recipientId}`).emit('dm:updated', message);
  ioInstance.to(`user:${message.senderId}`).emit('dm:updated', message);
}

export function emitDirectMessageDeleted(message) {
  if (!ioInstance || !message) return;
  ioInstance.to(`user:${message.recipientId}`).emit('dm:deleted', message);
  ioInstance.to(`user:${message.senderId}`).emit('dm:deleted', message);
}

/**
 * Avisa de cambios en el aula (tarea publicada, notas publicadas...). Con `classroomId` solo llega
 * a esa clase; sin él (reinicio de demo, mantenimiento global) se avisa a todos como antes.
 */
export function emitClassroomUpdate(payload) {
  if (!ioInstance || !payload) return;
  if (payload.classroomId) {
    ioInstance.to([`classroom:${Number(payload.classroomId)}`, 'admins']).emit('classroom:updated', payload);
    return;
  }
  ioInstance.to('role:student').emit('classroom:updated', payload);
  ioInstance.to('teachers').emit('classroom:updated', payload);
}
