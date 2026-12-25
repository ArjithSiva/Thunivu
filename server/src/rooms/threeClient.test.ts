import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import {
  SOCKET_EVENTS,
  type QueueStatusPayload,
  type RoomSnapshot,
} from '@thunivu/shared';
import { parseEnv } from '../config/env.js';
import { signSocketToken, verifyAuthToken } from '../middleware/auth.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { InMemoryUserStore } from '../services/userStore.js';
import { RoomManager } from './roomManager.js';

async function createSeededUser(
  userStore: InMemoryUserStore,
  email: string,
  pseudonym: string,
  isAdult = true,
) {
  return userStore.create({
    email,
    passwordHash: 'hash',
    role: 'student',
    verifyTokenHash: null,
    profile: {
      name: pseudonym,
      college: 'Test College',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      displayMode: 'pseudonym',
      enrolledSubjects: ['EE3251'],
    },
    pseudonym,
    avatar: 'circuit',
    consents: {
      isAdultConfirmed: isAdult,
      audioProcessing: true,
      analytics: true,
      transparencyAcknowledged: true,
      updatedAt: new Date().toISOString(),
    },
  });
}

describe('RoomManager Socket.IO integration', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startTestServer(twoPersonOfferMs = 80) {
    const appEnv = parseEnv({
      NODE_ENV: 'test',
      JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
    });
    const userStore = new InMemoryUserStore();
    const sessionStore = new InMemorySessionStore();
    const roomManager = new RoomManager({
      appEnv,
      userStore,
      sessionStore,
      twoPersonOfferMs,
      disconnectGraceMs: 200,
    });

    const server = http.createServer();
    const io = new SocketIOServer(server);
    io.use((socket, next) => {
      const token = String(socket.handshake.auth?.token ?? '');
      const payload = verifyAuthToken(appEnv, token);
      if (!payload || payload.purpose !== 'socket') {
        next(new Error('Unauthorized'));
        return;
      }
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      next();
    });
    roomManager.attachIO(io);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      io.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    function connectUser(userId: string): Promise<ClientSocket> {
      const token = signSocketToken(appEnv, { id: userId, role: 'student' });
      const client = ioClient(baseUrl, { auth: { token }, transports: ['websocket'] });
      cleanups.push(async () => {
        client.disconnect();
      });
      return new Promise((resolve, reject) => {
        client.on('connect', () => resolve(client));
        client.on('connect_error', reject);
      });
    }

    return { userStore, sessionStore, roomManager, connectUser };
  }

  it('matches 3 clients, completes all 3 rounds with synced timers, and hides userId/email', async () => {
    const { userStore, connectUser } = await startTestServer();
    const u1 = await createSeededUser(userStore, 'u1@example.edu', 'CircuitTiger');
    const u2 = await createSeededUser(userStore, 'u2@example.edu', 'BridgeWave');
    const u3 = await createSeededUser(userStore, 'u3@example.edu', 'OhmSpark');

    const [c1, c2, c3] = await Promise.all([
      connectUser(u1.id),
      connectUser(u2.id),
      connectUser(u3.id),
    ]);

    const joinedSnapshots: Record<string, RoomSnapshot> = {};
    let latestTimer: { endsAt: number; serverNow: number } | null = null;
    c1.on(SOCKET_EVENTS.TIMER_SYNC, (t: { endsAt: number; serverNow: number }) => {
      latestTimer = t;
    });
    const endedPromise = new Promise<void>((resolve) => {
      const onJoined = (key: string) => (snap: RoomSnapshot) => {
        joinedSnapshots[key] = snap;
        if (snap.status === 'ended' && snap.endReason === 'completed') {
          resolve();
        }
      };
      c1.on(SOCKET_EVENTS.ROOM_JOINED, onJoined('c1'));
      c2.on(SOCKET_EVENTS.ROOM_JOINED, onJoined('c2'));
      c3.on(SOCKET_EVENTS.ROOM_JOINED, onJoined('c3'));
    });

    const queuePayload = {
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      schoolMedium: 'any',
      textOnly: true,
      testFastTimers: true,
    };

    c1.emit(SOCKET_EVENTS.QUEUE_JOIN, queuePayload);
    c2.emit(SOCKET_EVENTS.QUEUE_JOIN, queuePayload);
    c3.emit(SOCKET_EVENTS.QUEUE_JOIN, queuePayload);

    // Wait until matched
    await new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (joinedSnapshots.c1 && joinedSnapshots.c2 && joinedSnapshots.c3) {
          clearInterval(check);
          resolve();
        }
      }, 20);
    });

    const snap = joinedSnapshots.c1!;
    expect(snap.status).toBe('active');
    expect(snap.totalRounds).toBe(3);

    await new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (latestTimer) {
          clearInterval(check);
          resolve();
        }
      }, 10);
    });
    expect(latestTimer!.endsAt).toBeGreaterThan(latestTimer!.serverNow);

    // Ensure no real userId or email leaked in ROOM_JOINED payload
    const serialized = JSON.stringify(snap);
    expect(serialized).not.toContain('u1@example.edu');
    expect(serialized).not.toContain(u1.id);

    // Let fast timers finish all 3 rounds (9 turns * 2s ~ 18s would be too slow -> end turns cleanly)
    const socketByPeer = new Map<string, ClientSocket>([
      [joinedSnapshots.c1!.yourSessionPeerId, c1],
      [joinedSnapshots.c2!.yourSessionPeerId, c2],
      [joinedSnapshots.c3!.yourSessionPeerId, c3],
    ]);

    const onTurnStart = (payload: { roomId: string; speakerPeerId: string | null }) => {
      const speaker = payload.speakerPeerId ? socketByPeer.get(payload.speakerPeerId) : null;
      if (speaker) {
        setTimeout(() => {
          speaker.emit(SOCKET_EVENTS.TURN_END, {
            roomId: payload.roomId,
            text: 'Clear explanation turn.',
          });
        }, 10);
      }
    };
    c1.on(SOCKET_EVENTS.TURN_START, onTurnStart);

    // Also finish the initial turn immediately
    const initialSpeaker = snap.activeSpeakerPeerId
      ? socketByPeer.get(snap.activeSpeakerPeerId)
      : null;
    initialSpeaker?.emit(SOCKET_EVENTS.TURN_END, {
      roomId: snap.roomId,
      text: 'Initial explainer turn.',
    });

    await endedPromise;
    expect(joinedSnapshots.c1?.status).toBe('ended');
    expect(joinedSnapshots.c1?.endReason).toBe('completed');
  }, 15000);

  it('blocks under-18 user from QUEUE_JOIN server-side', async () => {
    const { userStore, connectUser } = await startTestServer();
    const minor = await createSeededUser(userStore, 'minor@example.edu', 'YoungLearner', false);
    const client = await connectUser(minor.id);

    const status = await new Promise<QueueStatusPayload>((resolve) => {
      client.on(SOCKET_EVENTS.QUEUE_STATUS, resolve);
      client.emit(SOCKET_EVENTS.QUEUE_JOIN, {
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        level: 1,
      });
    });

    expect(status.status).toBe('error');
    expect(status.message).toMatch(/18\+/);
  });

  it('offers a 2-person circle with Malar after timeout when 2 students wait', async () => {
    const { userStore, connectUser } = await startTestServer(60);
    const u1 = await createSeededUser(userStore, 'a@example.edu', 'NodeLark');
    const u2 = await createSeededUser(userStore, 'b@example.edu', 'PrismKite');

    const [c1, c2] = await Promise.all([connectUser(u1.id), connectUser(u2.id)]);

    const offerPromise = new Promise<QueueStatusPayload>((resolve) => {
      c1.on(SOCKET_EVENTS.QUEUE_STATUS, (payload: QueueStatusPayload) => {
        if (payload.status === 'two_person_offer') resolve(payload);
      });
    });

    c1.emit(SOCKET_EVENTS.QUEUE_JOIN, { subjectCode: 'PH3151', unitId: 'ph3151-u1', level: 1 });
    c2.emit(SOCKET_EVENTS.QUEUE_JOIN, { subjectCode: 'PH3151', unitId: 'ph3151-u1', level: 1 });

    const offer = await offerPromise;
    expect(offer.offerTwoPerson).toBe(true);
    expect(offer.message).toMatch(/Malar/);
  });
});
