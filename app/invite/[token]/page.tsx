import { eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { SignOutButton } from '@/app/(dashboard)/[tenant]/sign-out-button';
import { tenantInvitations, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { getSession } from '@/lib/auth/context';
import { parseInviteToken } from '@/lib/invite-token';
import { AcceptButton, InviteAuthForm } from './accept-controls';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="rounded-lg border border-neutral-200 bg-white p-8 shadow-sm">{children}</div>
        <div className="mt-4 flex justify-center">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token: rawToken } = await params;
  const t = await getTranslations('invite');
  const tRoles = await getTranslations('team.roles');

  const token = parseInviteToken(rawToken);
  const invitation = token
    ? await withTenant(token.tenantId, async (tx) => {
        const [row] = await tx
          .select({
            email: tenantInvitations.email,
            role: tenantInvitations.role,
            acceptedAt: tenantInvitations.acceptedAt,
            expiresAt: tenantInvitations.expiresAt,
            tenantName: tenants.name,
          })
          .from(tenantInvitations)
          .innerJoin(tenants, eq(tenants.id, tenantInvitations.tenantId))
          .where(eq(tenantInvitations.tokenHash, token.secretHash));
        return row ?? null;
      })
    : null;

  // expired/accepted look exactly like invalid — never hint what exists
  if (!invitation || invitation.acceptedAt !== null || invitation.expiresAt < new Date()) {
    return (
      <Shell>
        <h1 className="mb-2 text-2xl font-bold">{t('invalidTitle')}</h1>
        <p className="text-sm text-neutral-600">{t('invalidBody')}</p>
      </Shell>
    );
  }

  const session = await getSession();
  const roleLabel = tRoles(invitation.role);

  return (
    <Shell>
      <h1 className="mb-1 text-2xl font-bold">{t('title', { tenantName: invitation.tenantName })}</h1>
      <p className="mb-6 text-sm text-neutral-600">
        {t('subtitle', { email: invitation.email, role: roleLabel })}
      </p>
      {session === null ? (
        <InviteAuthForm token={rawToken} email={invitation.email} />
      ) : session.user.email.toLowerCase() === invitation.email ? (
        <AcceptButton token={rawToken} />
      ) : (
        <div className="space-y-4">
          <p
            role="alert"
            className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {t('wrongAccount', { current: session.user.email, invited: invitation.email })}
          </p>
          <SignOutButton />
        </div>
      )}
    </Shell>
  );
}
