import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
// Exception to the withTenant rule: Better Auth operates exclusively on the
// global identity tables (user/session/account/verification), which are not
// tenant-scoped and carry no guest data.
// eslint-disable-next-line no-restricted-imports
import { db } from '@/db/client';
import { account, session, user, verification } from '@/db/schema';

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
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
