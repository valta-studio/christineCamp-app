import nodemailer from 'nodemailer';

/**
 * The one SMTP path for all outbound mail: mailpit in dev, an EU-region
 * provider (Postmark/Resend) via the same SMTP env in prod (Hard Rule 6).
 */
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? 'mailpit',
  port: Number(process.env.SMTP_PORT ?? 1025),
  secure: false,
});

export type Mail = {
  to: string[];
  subject: string;
  /** Plaintext part; always sent (fallback for clients that block HTML). */
  text: string;
  /** Optional HTML part rendered from the react.email template. */
  html?: string;
};

export async function sendMail(mail: Mail): Promise<void> {
  if (mail.to.length === 0) return;
  await transporter.sendMail({
    from: process.env.MAIL_FROM ?? 'noreply@campreg.local',
    to: mail.to.join(', '),
    subject: mail.subject,
    text: mail.text,
    ...(mail.html ? { html: mail.html } : {}),
  });
}
