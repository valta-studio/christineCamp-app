import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
// Exception to the withTenant rule: Better Auth operates exclusively on the
// global identity tables (user/session/account/verification), which are not
// tenant-scoped and carry no guest data.
// eslint-disable-next-line no-restricted-imports
import { db } from '@/db/client';
import { account, session, user, verification } from '@/db/schema';
import { localeFromCookieHeader } from '@/i18n/config';
import { sendMail } from '@/lib/mail';
import { resetPasswordEmail } from '@/lib/reset-password-email';

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user: resetUser, url }, request) => {
      // The reset request carries the requester's locale cookie — the email
      // follows the language the person was reading the form in.
      const locale = localeFromCookieHeader(request?.headers.get('cookie'));
      await sendMail(await resetPasswordEmail({ to: [resetUser.email], locale, link: url }));
    },
  },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 300,
    },
  },
});
