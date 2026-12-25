import type { AppEnv } from '../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailService {
  readonly mode: 'live' | 'mock';
  send(message: EmailMessage): Promise<{ delivered: boolean; mode: 'live' | 'mock' }>;
}

export function createEmailService(appEnv: AppEnv): EmailService {
  const configured = Boolean(appEnv.RESEND_API_KEY && appEnv.MAIL_FROM);

  if (!configured) {
    return {
      mode: 'mock',
      async send(_message: EmailMessage) {
        // Mock no-op: never log verification/reset tokens or secret contents.
        return { delivered: false, mode: 'mock' };
      },
    };
  }

  return {
    mode: 'live',
    async send(message: EmailMessage) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${appEnv.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: appEnv.MAIL_FROM,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      });
      return { delivered: response.ok, mode: 'live' };
    },
  };
}
