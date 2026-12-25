// Sends email through SMTP (for example Gmail with an app password). Without SMTP settings nothing is sent.
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let transport;
export const mailConfigured = () => Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);

/** True when the email was sent. */
export async function sendMail({ to, subject, text, replyTo }) {
  if (!mailConfigured()) return false;
  transport ??= nodemailer.createTransport({
    host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, requireTLS: env.smtp.port !== 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  try {
    await transport.sendMail({ from: `Clinq <${env.smtp.user}>`, to, subject, text, replyTo });
    return true;
  } catch (e) {
    logger.warn(`Email could not be sent: ${e.code || e.message}`);
    return false;
  }
}
