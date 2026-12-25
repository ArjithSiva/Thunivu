import crypto from 'node:crypto';
import type { LogoUploadResponse } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';

export const ALLOWED_LOGO_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);
export const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB cap

export interface CloudinaryService {
  readonly mode: 'live' | 'mock';
  uploadFacultyLogo(input: {
    buffer: Buffer;
    mimeType: string;
    originalName: string;
  }): Promise<LogoUploadResponse>;
}

/**
 * Cloudinary adapter exclusively for faculty college logos and syllabus attachments.
 * NEVER store student audio here.
 */
export function createCloudinaryService(appEnv: AppEnv): CloudinaryService {
  const configured = Boolean(
    appEnv.CLOUDINARY_CLOUD_NAME &&
      appEnv.CLOUDINARY_API_KEY &&
      appEnv.CLOUDINARY_API_SECRET,
  );

  return {
    mode: configured ? 'live' : 'mock',

    async uploadFacultyLogo(input): Promise<LogoUploadResponse> {
      if (!configured) {
        const fakeId = crypto.randomBytes(4).toString('hex');
        return {
          url: `https://res.cloudinary.com/demo/image/upload/thunivu-logo-${fakeId}.png`,
          mode: 'mock',
          demoLabel: 'Demo response',
        };
      }

      const timestamp = Math.floor(Date.now() / 1000).toString();
      const folder = 'thunivu/faculty-logos';
      const sigPayload = `folder=${folder}&timestamp=${timestamp}${appEnv.CLOUDINARY_API_SECRET}`;
      const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');

      const form = new FormData();
      const ab = input.buffer.buffer.slice(
        input.buffer.byteOffset,
        input.buffer.byteOffset + input.buffer.byteLength,
      ) as ArrayBuffer;
      form.append('file', new Blob([ab], { type: input.mimeType }), input.originalName);
      form.append('api_key', appEnv.CLOUDINARY_API_KEY!);
      form.append('timestamp', timestamp);
      form.append('folder', folder);
      form.append('signature', signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${appEnv.CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: 'POST', body: form },
      );
      if (!response.ok) {
        throw new Error(`Cloudinary upload failed with HTTP ${response.status}`);
      }
      const json = (await response.json()) as { secure_url?: string };
      if (!json.secure_url) {
        throw new Error('Cloudinary did not return a secure_url.');
      }

      return {
        url: json.secure_url,
        mode: 'live',
        demoLabel: null,
      };
    },
  };
}
