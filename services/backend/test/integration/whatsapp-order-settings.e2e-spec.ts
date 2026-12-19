import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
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
  const phoneNumberId = '300';
  const roleId = randomUUID();
  const whatsapp = {
    appId: '100',
    appSecret: 'fixture-app-secret',
    signupConfigId: '101',
    encryptionKey: 'ab'.repeat(32),
  };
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
    await db.getRepository(WhatsappOrderSettings).insert({
      phoneNumberId,
      organizationId: first.org_id,
      botUserId: first.sub,
    });
    service = new WhatsappOrderSettingsService(
      { whatsapp } as never,
      db.getRepository(WhatsappOrderSettings),
      db.getRepository(User),
    );
  });

  afterAll(async () => {
    if (!db?.isInitialized) return;
    await db.query(
      'DELETE FROM whatsapp_order_settings WHERE organization_id IN ($1, $2)',
      [first.org_id, second.org_id],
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

  it('retains the saved assignee and requires Meta authorization before processing the number', async () => {
    await expect(
      service.getForOrganization(first.org_id),
    ).resolves.toMatchObject({
      available: true,
      activationRequired: true,
      botUserId: first.sub,
    });
    await expect(service.save(first, {})).rejects.toMatchObject({
      status: 409,
    });
    await expect(service.findAssignment(phoneNumberId)).resolves.toBeNull();
    await expect(
      service.getForOrganization(second.org_id),
    ).resolves.toMatchObject({
      available: true,
      activationRequired: true,
      botUserId: null,
    });
    await expect(
      db.query(
        'UPDATE whatsapp_order_settings SET bot_user_id = $1 WHERE phone_number_id = $2',
        [second.sub, phoneNumberId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('connects and replaces the organization number through Meta without sharing credentials', async () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 86_400;
    const subscribed = new Set<string>();
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, options) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const parts = url.pathname.split('/');
        const endpoint = parts.at(-1);
        const businessId = parts.at(-2)!;
        const json = (value: unknown) => Promise.resolve(Response.json(value));
        switch (endpoint) {
          case 'access_token':
            return json({
              access_token: `token-${url.searchParams.get('code')}`,
            });
          case 'debug_token':
            return json({
              data: {
                is_valid: true,
                app_id: '100',
                scopes: [
                  'business_management',
                  'whatsapp_business_management',
                  'whatsapp_business_messaging',
                ],
                expires_at: expiresAt,
              },
            });
          case 'phone_numbers':
            return json({
              data: [
                {
                  id: businessId === '201' ? '301' : '302',
                  status: businessId === '201' ? 'CONNECTED' : 'PENDING',
                  platform_type: 'CLOUD_API',
                  display_phone_number: '+52 55 1234 5678',
                },
              ],
            });
          case 'subscribed_apps':
            if (options?.method === 'POST') {
              subscribed.add(businessId);
              return json({ success: true });
            }
            return json({
              data: subscribed.has(businessId)
                ? [{ whatsapp_business_api_data: { id: '100' } }]
                : [],
            });
          case 'register':
            return json({ success: true });
          case 'me':
            expect(options?.headers).toMatchObject({
              Authorization: 'Bearer token-replacement',
            });
            return json({ id: '800', client_business_id: '900' });
          case 'system_user_access_tokens':
            expect(businessId).toBe('900');
            expect(JSON.parse(options?.body as string)).toMatchObject({
              system_user_id: '800',
              set_token_expires_in_60_days: true,
            });
            return json({ access_token: 'token-renewed' });
          default:
            throw new Error('Unexpected Graph request');
        }
      });
    const signup = {
      code: 'first',
      organizationId: first.org_id,
      businessAccountId: '201',
      phoneNumberId: '301',
    };

    try {
      await expect(service.save(second, { signup })).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        service.save(first, { signup: { ...signup, phoneNumberId: '999' } }),
      ).rejects.toMatchObject({ status: 409 });
      await expect(service.save(first, { signup })).resolves.toMatchObject({
        connectedPhoneNumberId: '301',
        displayPhoneNumber: '+52 55 1234 5678',
        reauthorizationRequired: false,
      });
      await expect(
        service.save(second, {
          signup: { ...signup, organizationId: second.org_id },
        }),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        service.findOrganizationAssignment(second.org_id),
      ).resolves.toBeNull();
      const firstAssignment = (await service.findAssignment('301'))!;
      expect(firstAssignment.encryptedToken).toBeDefined();
      expect(firstAssignment.encryptedToken).not.toContain('token-first');
      expect(service.getAccessToken(firstAssignment)).toBe('token-first');
      await service.flagInvalidToken(firstAssignment);
      await expect(
        service.getForOrganization(first.org_id),
      ).resolves.toMatchObject({
        reauthorizationRequired: true,
      });

      await expect(
        service.save(first, {
          signup: {
            ...signup,
            code: 'replacement',
            businessAccountId: '202',
            phoneNumberId: '302',
          },
        }),
      ).resolves.toMatchObject({
        connectedPhoneNumberId: '302',
        reauthorizationRequired: false,
      });
      await expect(service.findAssignment('301')).resolves.toBeNull();
      await expect(service.findAssignment(phoneNumberId)).resolves.toBeNull();
      const latest = (await service.findOrganizationAssignment(first.org_id))!;
      expect(service.getAccessToken(latest)).toBe('token-replacement');
      await expect(
        db
          .getRepository(WhatsappOrderSettings)
          .countBy({ organizationId: first.org_id }),
      ).resolves.toBe(1);

      await service.save(second, {
        signup: { ...signup, code: 'second', organizationId: second.org_id },
      });
      await db.getRepository(WhatsappOrderSettings).update('302', {
        tokenExpiresAt: new Date(Date.now() + 86_400_000),
      });
      service.onApplicationBootstrap();
      let renewedToken: string | undefined;
      for (let attempt = 0; attempt < 50; attempt++) {
        const renewed = (await service.findAssignment('302'))!;
        renewedToken = service.getAccessToken(renewed);
        if (renewedToken === 'token-renewed') break;
        await delay(20);
      }
      expect(renewedToken).toBe('token-renewed');
      const other = (await service.findAssignment('301'))!;
      expect(other.organizationId).toBe(second.org_id);
      expect(service.getAccessToken(other)).toBe('token-second');
    } finally {
      service.onModuleDestroy();
      fetch.mockRestore();
    }
  });
});
