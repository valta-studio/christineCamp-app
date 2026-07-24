// Authority credentials live in env/secret files only — never in the DB, repo,
// or images (Hard Rule 6). The UI may only ever see presence, not values.

export type SecretPresence = { name: string; present: boolean };

const TENANT_SECRETS: Record<'AT' | 'CZ', string[]> = {
  AT: ['FERATEL_USERNAME', 'FERATEL_PASSWORD'],
  CZ: ['UBYPORT_USERNAME', 'UBYPORT_PASSWORD'],
};

export function secretPresence(country: 'AT' | 'CZ'): SecretPresence[] {
  return TENANT_SECRETS[country].map((name) => ({
    name,
    present: Boolean(process.env[name]?.trim()),
  }));
}
