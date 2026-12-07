import { describe, expect, it } from 'vitest';
import { createSmtpTransport, sendWithSmtp, smtpMail, type SmtpTransport } from './mail.smtp';

const message = {
  to: 'staff@example.com',
  subject: 'Your sign-in code: 123456',
  body: 'Line one\n\nLine two',
};

describe('SMTP email', () => {
  it('sends one plain-text message from the configured sender', async () => {
    const sent: unknown[] = [];
    const transport: SmtpTransport = {
      sendMail: async (mail) => {
        sent.push(mail);
        return { messageId: 'x' };
      },
    };
    await sendWithSmtp(message, { transport, from: 'Leave <leave@example.com>' });
    expect(sent).toEqual([
      {
        from: 'Leave <leave@example.com>',
        to: 'staff@example.com',
        subject: message.subject,
        text: message.body,
      },
    ]);
  });

  it('passes a failure on to the caller, who decides what to do', async () => {
    const transport: SmtpTransport = {
      sendMail: async () => {
        throw new Error('535 Username and Password not accepted');
      },
    };
    await expect(sendWithSmtp(message, { transport, from: 'x@example.com' })).rejects.toThrow('535');
  });

  it('never sends HTML or attachments', () => {
    expect(Object.keys(smtpMail(message, 'x@example.com')).sort()).toEqual(['from', 'subject', 'text', 'to']);
  });

  it('really builds and sends a message (nodemailer stream transport, no network)', async () => {
    const nodemailer = await import('nodemailer');
    const stream = nodemailer.default.createTransport({ streamTransport: true, buffer: true });
    const info = (await stream.sendMail(smtpMail(message, 'Leave <leave@example.com>'))) as {
      message: Buffer;
    };
    const raw = info.message.toString('utf8');
    expect(raw).toContain('To: staff@example.com');
    expect(raw).toContain('From: Leave <leave@example.com>');
    expect(raw).toContain('Subject: Your sign-in code: 123456');
    expect(raw).toContain('Line two');
  });

  it('makes a transport without opening a connection', () => {
    const transport = createSmtpTransport({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'leave@example.com',
      password: 'not-a-real-password',
      from: 'leave@example.com',
    });
    expect(typeof transport.sendMail).toBe('function');
  });
});
