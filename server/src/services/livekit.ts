import crypto from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import type { LiveKitTokenResponse } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';

export interface LiveKitService {
  readonly mode: 'live' | 'mock';
  createAudioToken(input: {
    roomId: string;
    displayName: string;
    sessionPeerId?: string;
  }): Promise<LiveKitTokenResponse>;
}

export function createLiveKitService(appEnv: AppEnv): LiveKitService {
  const configured = Boolean(
    appEnv.LIVEKIT_URL && appEnv.LIVEKIT_API_KEY && appEnv.LIVEKIT_API_SECRET,
  );

  if (!configured) {
    return {
      mode: 'mock',
      async createAudioToken(input): Promise<LiveKitTokenResponse> {
        const randomIdentity = `lk_${crypto.randomBytes(8).toString('hex')}`;
        return {
          mode: 'mock',
          roomId: input.roomId,
          identity: randomIdentity,
          displayName: input.displayName,
          token: null,
          url: null,
          audioOnly: true,
          recorded: false,
          demoLabel: 'Demo response',
          message: 'LiveKit credentials are not configured — use text-only mode for this room.',
        };
      },
    };
  }

  return {
    mode: 'live',
    async createAudioToken(input): Promise<LiveKitTokenResponse> {
      // Always a random per-session LiveKit identity — never user._id or email.
      const randomIdentity = `lk_${crypto.randomBytes(8).toString('hex')}`;
      const at = new AccessToken(appEnv.LIVEKIT_API_KEY!, appEnv.LIVEKIT_API_SECRET!, {
        identity: randomIdentity,
        name: input.displayName,
        ttl: '1h',
      });
      at.addGrant({
        roomJoin: true,
        room: input.roomId,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      });

      const token = await at.toJwt();
      return {
        mode: 'live',
        roomId: input.roomId,
        identity: randomIdentity,
        displayName: input.displayName,
        token,
        url: appEnv.LIVEKIT_URL!,
        audioOnly: true,
        recorded: false,
        demoLabel: null,
        message: 'Audio-only room token issued. Audio is never recorded.',
      };
    },
  };
}
