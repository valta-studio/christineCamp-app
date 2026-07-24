export const ROLE_ORDER = {
  readonly: 0,
  reception: 1,
  manager: 2,
  owner: 3,
} as const;

export type Role = keyof typeof ROLE_ORDER;

export function roleAtLeast(role: Role, min: Role): boolean {
  return ROLE_ORDER[role] >= ROLE_ORDER[min];
}
