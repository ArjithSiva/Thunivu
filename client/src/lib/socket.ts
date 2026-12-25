import { io, type Socket } from 'socket.io-client';
import { SocketTokenResponseSchema } from '@thunivu/shared';
import { apiRequest } from './api.js';

export function createThunivuSocket(): Socket {
  const url =
    (import.meta.env.VITE_SOCKET_URL as string | undefined) ||
    window.location.origin;

  return io(url, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: false,
    auth: (cb) => {
      // Always request a fresh 60s token on every connect/reconnect attempt.
      apiRequest<unknown>('/api/auth/socket-token', { method: 'POST' })
        .then((raw) => {
          const parsed = SocketTokenResponseSchema.parse(raw);
          cb({ token: parsed.token });
        })
        .catch(() => {
          cb({ token: '' });
        });
    },
  });
}
