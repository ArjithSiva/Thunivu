import http from 'node:http';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { verifyAuthToken } from './middleware/auth.js';
import { RoomManager } from './rooms/roomManager.js';
import { InMemorySessionStore, MongoSessionStore } from './services/sessionStore.js';
import { InMemoryUserStore, MongoUserStore } from './services/userStore.js';

async function start() {
  if (env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGO_DB_NAME });
      console.log(`Connected to MongoDB database "${env.MONGO_DB_NAME}"`);
    } catch (error) {
      console.error(
        'MongoDB connection failed; check MONGODB_URI.',
        error instanceof Error ? error.message : 'Unknown error',
      );
      process.exit(1);
    }
  } else {
    console.log('MONGODB_URI not set — running with in-memory mock store (Demo response mode).');
  }

  const userStore = env.MONGODB_URI ? new MongoUserStore() : new InMemoryUserStore();
  const sessionStore = env.MONGODB_URI ? new MongoSessionStore() : new InMemorySessionStore();
  const roomManager = new RoomManager({ appEnv: env, userStore, sessionStore });

  const app = createApp(env, { userStore, sessionStore, roomManager });
  const httpServer = http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    const payload = token ? verifyAuthToken(env, token) : null;
    if (!payload || payload.purpose !== 'socket') {
      next(new Error('Unauthorized socket connection'));
      return;
    }
    socket.data.userId = payload.sub;
    socket.data.role = payload.role;
    next();
  });

  roomManager.attachIO(io);

  httpServer.listen(env.PORT, () => {
    console.log(`Thunivu server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  function shutdown(signal: string) {
    console.log(`Received ${signal}, shutting down server...`);
    io.close();
    httpServer.close(() => {
      void mongoose.disconnect().finally(() => process.exit(0));
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void start();
