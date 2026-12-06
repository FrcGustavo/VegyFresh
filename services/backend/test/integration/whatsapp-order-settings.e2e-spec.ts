import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { entityPaths, migrationPaths } from '../../src/database/discovery';
import { User } from '../../src/users/entities/user.entity';
import { WhatsappOrderSettings } from '../../src/whatsapp/entities/whatsapp-order-settings.entity';
import { WhatsappOrderSettingsService } from '../../src/whatsapp/whatsapp-order-settings.service';

const integration =
  process.env.IDENTITY_TEST_HOST === 'identity-db' ? describe : describe.skip;

integration('WhatsApp order settings (PostgreSQL)', () => {
  let db: DataSource;
  let service: WhatsappOrderSettingsService;
  const phoneNumberId = randomUUID();
  const roleId = randomUUID();
  const verifyToken = 'whatsapp-test-verification';
  const first = {
    sub: randomUUID(),
    org_id: randomUUID(),
    email: 'wa-first@example.test',
    role: 'owner',
    permissions: ['*'],
  };
  const second = {
    sub: randomUUID(),
    org_id: randomUUID(),
    email: 'wa-second@example.test',
    role: 'owner',
    permissions: ['*'],
  };

  beforeAll(async () => {
    db = new DataSource({
      type: 'postgres',
      host: process.env.POSTGRES_HOST,
      port: Number(process.env.POSTGRES_PORT),
      username: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
      entities: entityPaths(),
      migrations: migrationPaths(),
      synchronize: false,
    });
    await db.initialize();
    await db.runMigrations();
    await db.query(
      'INSERT INTO roles (id, name, permissions) VALUES ($1, $2, $3)',
      [roleId, 'whatsapp-settings-test', '[]'],
    );
    for (const user of [first, second]) {
      await db.query(
        'INSERT INTO organizations (id, folio, name) VALUES ($1, $2, $2)',
        [user.org_id, user.org_id],
      );
      await db.query(
        'INSERT INTO users (id, name, email, folio, role_id, organization_id) VALUES ($1, $2, $2, $3, $4, $5)',
        [user.sub, user.email, user.sub, roleId, user.org_id],
      );
    }
    service = new WhatsappOrderSettingsService(
      { whatsapp: { phoneNumberId, verifyToken } } as never,
      db.getRepository(WhatsappOrderSettings),
      db.getRepository(User),
    );
  });

  afterAll(async () => {
    if (!db?.isInitialized) return;
    await db.query(
      'DELETE FROM whatsapp_order_settings WHERE phone_number_id = $1',
      [phoneNumberId],
    );
    await db.query('DELETE FROM users WHERE id IN ($1, $2)', [
      first.sub,
      second.sub,
    ]);
    await db.query('DELETE FROM organizations WHERE id IN ($1, $2)', [
      first.org_id,
      second.org_id,
    ]);
    await db.query('DELETE FROM roles WHERE id = $1', [roleId]);
    await db.destroy();
  });

  it('links the signed-in organization and prevents assignment across organizations', async () => {
    await expect(
      service.getForOrganization(first.org_id),
    ).resolves.toMatchObject({ activationRequired: true });
    await expect(service.save(first, {})).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      service.save(first, { verifyToken, botUserId: second.sub }),
    ).rejects.toMatchObject({ status: 404 });

    await expect(service.save(first, { verifyToken })).resolves.toMatchObject({
      botUserId: first.sub,
    });
    await expect(service.save(first, {})).resolves.toMatchObject({
      activationRequired: false,
      botUserId: first.sub,
    });
    await expect(service.save(second, { verifyToken })).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      service.getForOrganization(second.org_id),
    ).resolves.toMatchObject({ available: false, botUserId: null });
    await expect(
      service.findAssignment('different-number'),
    ).resolves.toBeNull();
    await expect(service.findAssignment(phoneNumberId)).resolves.toMatchObject({
      organizationId: first.org_id,
      botUserId: first.sub,
    });

    await expect(
      db.query(
        'UPDATE whatsapp_order_settings SET bot_user_id = $1 WHERE phone_number_id = $2',
        [second.sub, phoneNumberId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
});
