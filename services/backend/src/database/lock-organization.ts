import type { EntityManager } from 'typeorm';

export async function lockOrganization(
  manager: EntityManager,
  organizationId: string,
) {
  await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
    organizationId,
  ]);
}
