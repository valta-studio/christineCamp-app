import { count, desc, eq, isNull } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { TablePagination } from '@/components/ui/pagination';
import { ResponsiveTable } from '@/components/ui/responsive-table';
import { tenantInvitations, tenantMemberships, user } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { paginate } from '@/lib/pagination';
import { MemberDetailsDialog } from './member-details-dialog';
import { InviteForm, MemberControls, RevokeInviteButton } from './team-controls';

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx || !roleAtLeast(ctx.role, 'manager')) notFound();

  const { page } = await searchParams;
  const t = await getTranslations('team');
  const format = await getFormatter();

  const { members, membersSlice, invitations } = await withTenant(ctx.tenantId, async (tx) => {
    const [countRow] = await tx.select({ total: count() }).from(tenantMemberships);
    const membersSlice = paginate(page, countRow?.total ?? 0);

    return {
      membersSlice,
      members: await tx
        .select({
          membershipId: tenantMemberships.id,
          userId: tenantMemberships.userId,
          name: user.name,
          email: user.email,
          role: tenantMemberships.role,
          createdAt: tenantMemberships.createdAt,
        })
        .from(tenantMemberships)
        .innerJoin(user, eq(user.id, tenantMemberships.userId))
        .orderBy(tenantMemberships.createdAt)
        .limit(membersSlice.pageSize)
        .offset(membersSlice.offset),
      invitations: await tx
        .select({
          id: tenantInvitations.id,
          email: tenantInvitations.email,
          role: tenantInvitations.role,
          expiresAt: tenantInvitations.expiresAt,
          createdAt: tenantInvitations.createdAt,
        })
        .from(tenantInvitations)
        .where(isNull(tenantInvitations.acceptedAt))
        .orderBy(desc(tenantInvitations.createdAt)),
    };
  });

  const now = new Date();

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <section className="surface-card p-5 md:p-6">
        <h2 className="section-title mb-4">{t('members')}</h2>
        <ResponsiveTable
          variant="flat"
          minWidthClassName="lg:min-w-[560px]"
          rowTestId="team-member-row"
          columns={[
            { id: 'member', header: t('member'), card: 'title' },
            { id: 'role', header: t('role'), card: 'action' },
          ]}
          rows={members.map((m) => ({
            id: m.membershipId,
            cells: [
              <span key="member">
                <span className="card-title block">{m.name}</span>
                <span className="block text-xs font-normal tracking-normal text-neutral-500">
                  {m.email}
                </span>
                <MemberDetailsDialog
                  member={{
                    name: m.name,
                    email: m.email,
                    role: m.role,
                    createdAt: m.createdAt,
                    isSelf: m.userId === ctx.userId,
                  }}
                />
              </span>,
              <MemberControls
                key="controls"
                tenantSlug={tenant}
                membershipId={m.membershipId}
                role={m.role}
                isSelf={m.userId === ctx.userId}
                viewerRole={ctx.role}
              />,
            ],
          }))}
        />
        <div className="mt-4 empty:hidden">
          <TablePagination basePath={`/${tenant}/team`} slice={membersSlice} />
        </div>
      </section>

      <section className="surface-card p-5 md:p-6">
        <h2 className="section-title mb-1">{t('invitations')}</h2>
        <p className="mb-4 text-sm text-neutral-600">{t('invitationsHint')}</p>
        <InviteForm tenantSlug={tenant} viewerRole={ctx.role} />
        {invitations.length > 0 && (
          <ul className="mt-4 divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-100 text-sm">
            {invitations.map((inv) => {
              const expired = inv.expiresAt < now;
              return (
                <li
                  key={inv.id}
                  data-testid="team-invitation-row"
                  className="flex items-center justify-between gap-3 bg-neutral-50/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <span className="block truncate font-medium text-neutral-900">{inv.email}</span>
                    <span className="block text-xs text-neutral-500">
                      {t(`roles.${inv.role}`)} ·{' '}
                      {expired
                        ? t('inviteExpired')
                        : t('inviteExpires', {
                            date: format.dateTime(inv.expiresAt, { dateStyle: 'medium' }),
                          })}
                    </span>
                  </div>
                  <RevokeInviteButton tenantSlug={tenant} invitationId={inv.id} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
