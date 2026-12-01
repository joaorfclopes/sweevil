import * as Sentry from '@sentry/node';
import nodemailer from 'nodemailer';

let _etherealAccount = null;

const getTransporter = async () => {
  if (process.env.MAILING_SERVICE_CLIENT_ID) {
    return nodemailer.createTransport({
      service: 'gmail',
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: {
        type: 'OAuth2',
        user: process.env.VITE_SENDER_EMAIL_ADDRESS,
        clientId: process.env.MAILING_SERVICE_CLIENT_ID,
        clientSecret: process.env.MAILING_SERVICE_CLIENT_SECRET,
        refreshToken: process.env.MAILING_SERVICE_REFRESH_TOKEN,
      },
    });
  }
  if (!_etherealAccount) {
    _etherealAccount = await nodemailer.createTestAccount();
    console.log(`[email] Ethereal test account: ${_etherealAccount.user}`);
    console.log('[email] View sent emails at: https://ethereal.email/messages');
  }
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: _etherealAccount.user, pass: _etherealAccount.pass },
  });
};

export const sendMail = async (mailOptions) => {
  if (process.env.DISABLE_EMAILS === 'true') return;
  let timeout;
  try {
    const info = await Promise.race([
      (async () => {
        const transporter = await getTransporter();
        return transporter.sendMail(mailOptions);
      })(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Email send timed out after 60000 ms')), 60000);
      }),
    ]);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) console.log(`[email] Preview: ${previewUrl}`);
    return true;
  } catch (err) {
    console.error('[email] ERROR:', err.message);
    Sentry.captureException(err);
    return false;
  } finally {
    clearTimeout(timeout);
  }
};
