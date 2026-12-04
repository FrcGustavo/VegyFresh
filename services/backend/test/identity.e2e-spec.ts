import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { parseMicrosipImport } from '../src/catalog/microsip-import/microsip-import.middleware';
import { PriceList } from '../src/catalog/price-lists/entities/price-list.entity';
import { ProductPrice } from '../src/catalog/product-prices/entities/product-price.entity';
import { Product } from '../src/catalog/products/entities/product.entity';
import { Client } from '../src/clients/entities/client.entity';
import { ExternalIdentity } from '../src/identity/entities/external-identity.entity';
import { Organization } from '../src/organizations/entities/organization.entity';
import { CatalogResource } from '../src/organizations/dto/delete-catalog.dto';
import { Order, OrderOrigin } from '../src/orders/entities/order.entity';
import { OrderItem } from '../src/orders/entities/order-item.entity';
import { InventoryMovement } from '../src/inventory/entities/inventory-movement.entity';
import { Purchase } from '../src/purchase/entities/purchase.entity';
import { PurchaseService } from '../src/purchase/purchase.service';
import { Role } from '../src/roles/entities/role.entity';
import { Supplier } from '../src/suppliers/entities/supplier.entity';
import { User } from '../src/users/entities/user.entity';

const issuer = 'https://identity.e2e.test/';
const audience = 'vegyfresh-api';
const adminClientId = 'vegyfresh-admin';
const portalClientId = 'vegyfresh-portal';
const keyId = 'vegyfresh-identity-e2e-key';
const provisioningSecret = 'e2e-only-oidc-provisioning-secret-32-bytes';

type AuthProfileResponse = {
  user: { id: string; email: string; name: string };
  organization: { id: string } | null;
  role: { id: string; name: string; permissions: string[] };
};

type CreatedOrganizationResponse = { id: string };

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const privateKeyPem = privateKey
  .export({ type: 'pkcs8', format: 'pem' })
  .toString();
const jwks = {
  keys: [
    {
      ...publicKey.export({ format: 'jwk' }),
      kid: keyId,
      alg: 'RS256',
      use: 'sig',
    },
  ],
};
const jwtService = new JwtService();

function createAccessToken(
  subject: string,
  clientId: string,
  scope: string,
  additionalClaims: Record<string, unknown> = {},
  tokenAudience: string | string[] = audience,
) {
  return jwtService.sign(
    {
      sub: subject,
      client_id: clientId,
      jti: randomUUID(),
      scope,
      ...additionalClaims,
    },
    {
      privateKey: privateKeyPem,
      algorithm: 'RS256',
      issuer,
      audience: tokenAudience,
      expiresIn: '5m',
      header: { alg: 'RS256', kid: keyId, typ: 'at+jwt' },
    },
  );
}

const describeIntegration =
  process.env.IDENTITY_HTTP_TEST === 'true' ? describe : describe.skip;

describeIntegration('OIDC identity and tenant e2e', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwksServer: Server;
  let issuerUrl: string;
  let orgA: Organization;
  let orgB: Organization;
  let userA: User;
  let userB: User;
  let portalClient: Client;
  let role: Role;
  let subjectA: string;
  let subjectB: string;
  let portalSubject: string;
  let externalIdentities: string[] = [];
  const userIds: string[] = [];
  const clientIds: string[] = [];
  const organizationIds: string[] = [];
  let roleId: string | undefined;

  beforeAll(async () => {
    jwksServer = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(jwks));
    });
    await new Promise<void>((resolve, reject) => {
      jwksServer.once('error', reject);
      jwksServer.listen(0, '127.0.0.1', resolve);
    });
    const serverAddress = jwksServer.address();
    if (!serverAddress || typeof serverAddress === 'string') {
      throw new Error('The test JWKS server did not bind a TCP port');
    }
    issuerUrl = `http://127.0.0.1:${serverAddress.port}/jwks`;

    process.env.OIDC_ISSUER = issuer;
    process.env.OIDC_JWKS_URI = issuerUrl;
    process.env.OIDC_API_AUDIENCE = audience;
    process.env.OIDC_ADMIN_CLIENT_ID = adminClientId;
    process.env.OIDC_PORTAL_CLIENT_ID = portalClientId;
    process.env.OIDC_PROVISIONING_SECRET = provisioningSecret;

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ logger: false });
    app.use(parseMicrosipImport);
    app.setGlobalPrefix('api/v1');
    await app.init();

    dataSource = app.get(DataSource);
    const suffix = Date.now().toString(36);
    subjectA = `identity-e2e-user-a-${suffix}`;
    subjectB = `identity-e2e-user-b-${suffix}`;
    portalSubject = `identity-e2e-client-${suffix}`;
    const organizationRepository = dataSource.getRepository(Organization);
    const roleRepository = dataSource.getRepository(Role);
    const userRepository = dataSource.getRepository(User);
    const clientRepository = dataSource.getRepository(Client);
    const identityRepository = dataSource.getRepository(ExternalIdentity);

    role = await roleRepository.save(
      roleRepository.create({
        name: `identity-e2e-${suffix}`,
        permissions: [{ resource: 'orders', action: 'read' }],
      }),
    );
    roleId = role.id;
    orgA = await organizationRepository.save(
      organizationRepository.create({
        folio: `ID-E2E-A-${suffix}`,
        name: 'Identity E2E Organization A',
      }),
    );
    orgB = await organizationRepository.save(
      organizationRepository.create({
        folio: `ID-E2E-B-${suffix}`,
        name: 'Identity E2E Organization B',
      }),
    );
    organizationIds.push(orgA.id, orgB.id);

    userA = await userRepository.save(
      userRepository.create({
        name: 'Mapped User A',
        folio: `U-E2E-A-${suffix}`,
        email: `identity-e2e-a-${suffix}@example.test`,
        role_id: role.id,
        role,
        organization_id: orgA.id,
        organization: orgA,
        avatar_url: null,
      }),
    );
    userB = await userRepository.save(
      userRepository.create({
        name: 'Mapped User B',
        folio: `U-E2E-B-${suffix}`,
        email: `identity-e2e-b-${suffix}@example.test`,
        role_id: role.id,
        role,
        organization_id: orgB.id,
        organization: orgB,
        avatar_url: null,
      }),
    );
    userIds.push(userA.id, userB.id);

    portalClient = await clientRepository.save(
      clientRepository.create({
        name: 'Mapped Portal Client',
        folio: `C-E2E-${suffix}`,
        phone_number: '+5215550000000',
        email: `identity-e2e-client-${suffix}@example.test`,
        organization_id: orgB.id,
        organization: orgB,
      }),
    );
    clientIds.push(portalClient.id);

    const mappings = [
      {
        subject: subjectA,
        identity_type: 'user' as const,
        user_id: userA.id,
        client_id: null,
      },
      {
        subject: subjectB,
        identity_type: 'user' as const,
        user_id: userB.id,
        client_id: null,
      },
      {
        subject: portalSubject,
        identity_type: 'portal-client' as const,
        user_id: null,
        client_id: portalClient.id,
      },
    ];
    const savedMappings = await identityRepository.save(
      mappings.map((mapping) =>
        identityRepository.create({ issuer, ...mapping }),
      ),
    );
    externalIdentities = savedMappings.map((identity) => identity.id);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (externalIdentities.length) {
        await dataSource
          .getRepository(ExternalIdentity)
          .delete(externalIdentities);
      }
      if (clientIds.length) {
        await dataSource.getRepository(Client).delete(clientIds);
      }
      if (userIds.length) {
        await dataSource.getRepository(User).delete(userIds);
      }
      if (roleId) {
        await dataSource.getRepository(Role).delete(roleId);
      }
      if (organizationIds.length) {
        await dataSource.getRepository(Organization).delete(organizationIds);
      }
    }
    await app?.close();
    if (jwksServer?.listening) {
      await new Promise<void>((resolve, reject) => {
        jwksServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  function provisionAdmin(
    token: string,
    subject: string,
    email: string,
    profile: { name?: string; emailVerified?: boolean } = {},
    secret = provisioningSecret,
  ) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/provision-admin')
      .set('Authorization', `Bearer ${token}`)
      .set('x-provisioning-secret', secret)
      .send({ issuer, subject, email, emailVerified: true, ...profile });
  }

  it('loads each admin profile and organization from the explicit local mapping', async () => {
    const tokenA = createAccessToken(
      subjectA,
      adminClientId,
      'openid vegyfresh-api',
      {
        role: 'attacker-admin',
        permissions: ['*'],
        org_id: orgB.id,
        email: userB.email,
      },
    );
    const tokenB = createAccessToken(subjectB, adminClientId, 'openid', {}, [
      audience,
      `${issuer}userinfo`,
    ]);

    const profileA = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(profileA.body).toMatchObject({
      user: { id: userA.id, email: userA.email },
      organization: { id: orgA.id },
      role: { id: role.id, name: role.name },
    });
    expect(profileA.body).not.toMatchObject({
      organization: { id: orgB.id },
      role: { name: 'attacker-admin' },
    });

    const profileB = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(profileB.body).toMatchObject({
      user: { id: userB.id, email: userB.email },
      organization: { id: orgB.id },
      role: { id: role.id, name: role.name },
    });
  });

  it('authorizes Microsip preview from the persisted role and enforces organization scope', async () => {
    const path = '/api/v1/catalog/microsip-import/preview';
    const token = createAccessToken(
      subjectA,
      adminClientId,
      'openid vegyfresh-api',
    );
    const payload = {
      organizationId: orgA.id,
      company: 'http-pilot',
      products: [],
      priceLists: [],
      prices: [],
      clients: [],
    };
    await request(app.getHttpServer()).post(path).send(payload).expect(401);
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(403);

    const roleRepository = dataSource.getRepository(Role);
    const previousPermissions = role.permissions;
    try {
      role.permissions = [
        ...previousPermissions,
        { resource: 'catalog', action: 'manage' },
      ];
      await roleRepository.save(role);
      await request(app.getHttpServer())
        .post(path)
        .set('Authorization', `Bearer ${token}`)
        .send({ ...payload, organizationId: orgB.id })
        .expect(403);
      const preview = await request(app.getHttpServer())
        .post(path)
        .set('Authorization', `Bearer ${token}`)
        .send(payload)
        .expect(200);
      expect(preview.body).toMatchObject({
        mode: 'preview',
        appliedAt: null,
        products: { created: 0, updated: 0, unchanged: 0 },
      });
      await request(app.getHttpServer())
        .post('/api/v1/catalog/microsip-import/apply')
        .set('Authorization', `Bearer ${token}`)
        .send(payload)
        .expect(400);
      const key = randomUUID();
      const apply = await request(app.getHttpServer())
        .post('/api/v1/catalog/microsip-import/apply')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send(payload)
        .expect(200);
      expect(apply.body).toMatchObject({
        mode: 'apply',
        priceLists: { created: 0 },
      });
      const replay = await request(app.getHttpServer())
        .post('/api/v1/catalog/microsip-import/apply')
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', key)
        .send(payload)
        .expect(200);
      expect(replay.body).toEqual(apply.body);
      await dataSource.query(
        'DELETE FROM microsip_catalog_import_receipts WHERE organization_id = $1 AND idempotency_key = $2',
        [orgA.id, key],
      );
    } finally {
      role.permissions = previousPermissions;
      await roleRepository.save(role);
    }
  });

  it('purges only selected resources in the caller organization and rolls back dependency conflicts', async () => {
    const scope = { organization_id: orgA.id };
    const path = (id: string) => `/api/v1/organizations/${id}/catalog/purge`;
    const token = createAccessToken(
      subjectA,
      adminClientId,
      'openid vegyfresh-api',
    );
    const purge = (
      resources: CatalogResource[],
      organizationName = orgA.name,
      id = orgA.id,
    ) =>
      request(app.getHttpServer())
        .post(path(id))
        .set('Authorization', `Bearer ${token}`)
        .send({ resources, organizationName });
    await purge([CatalogResource.Clients]).expect(403);
    const owner = await dataSource
      .getRepository(Role)
      .findOneByOrFail({ name: 'owner' });
    await dataSource.manager.update(User, userA.id, { role_id: owner.id });

    try {
      await purge([CatalogResource.Clients], orgB.name, orgB.id).expect(404);
      await purge([], orgA.name).expect(400);
      await purge([CatalogResource.Clients], orgA.name.toLowerCase()).expect(
        400,
      );
      await dataSource.manager.update(Organization, orgA.id, {
        purchase_folio_prefix: 'C',
      });
      const supplier = await dataSource.manager.save(Supplier, {
        ...scope,
        folio: 'S-1',
        name: 'Proveedor',
      });
      const list = await dataSource.manager.save(PriceList, {
        ...scope,
        folio: 'LP-1',
        name: 'Mayoreo',
      });
      const client = await dataSource.manager.save(Client, {
        ...scope,
        folio: 'C-1',
        name: 'Cliente',
        phone_number: '5550000',
        price_list_id: list.id,
      });
      const product = await dataSource.manager.save(Product, {
        ...scope,
        folio: 'P-1',
        name: 'Tomate',
        supplier_id: supplier.id,
        stock: 10,
      });
      await dataSource.manager.save(ProductPrice, {
        ...scope,
        product_id: product.id,
        price_list_id: list.id,
        price: 20,
      });
      const order = await dataSource.manager.save(Order, {
        ...scope,
        folio: 'O-1',
        client_id: client.id,
        user_id: userA.id,
        total_amount: 20,
        origin: OrderOrigin.ADMIN,
      });
      await dataSource.manager.insert(OrderItem, {
        order_id: order.id,
        product_id: product.id,
        quantity: 1,
        unit_price: 20,
        subtotal: 20,
      });
      const purchases = app.get(PurchaseService);
      const purchaseInput = {
        supplier_id: supplier.id,
        items: [{ product_id: product.id, quantity: 4, unit_cost: 15 }],
      };
      await purchases.create(purchaseInput, orgA.id, userA.id);
      await purchases.create(purchaseInput, orgA.id, userA.id);
      await purge([CatalogResource.Orders, CatalogResource.Products]).expect(
        409,
      );
      expect(await dataSource.manager.countBy(Order, scope)).toBe(1);
      expect(await dataSource.manager.countBy(ProductPrice, scope)).toBe(1);
      expect(await dataSource.manager.countBy(InventoryMovement, scope)).toBe(
        2,
      );

      await purge([CatalogResource.Purchases]).expect(204);
      const savedProduct = await dataSource.manager.findOneByOrFail(Product, {
        id: product.id,
      });
      expect(Number(savedProduct.stock)).toBe(10);
      expect(await dataSource.manager.countBy(Order, scope)).toBe(1);
      await purchases.create(purchaseInput, orgA.id, userA.id);

      await purge(Object.values(CatalogResource)).expect(204);
      for (const entity of [
        Order,
        Purchase,
        Client,
        Product,
        PriceList,
        Supplier,
        ProductPrice,
        InventoryMovement,
      ]) {
        expect(await dataSource.manager.countBy(entity, scope)).toBe(0);
      }
      expect(
        await dataSource.manager.existsBy(Client, { id: portalClient.id }),
      ).toBe(true);
      expect(await dataSource.manager.existsBy(User, { id: userA.id })).toBe(
        true,
      );
      expect(
        await dataSource.manager.existsBy(Organization, { id: orgA.id }),
      ).toBe(true);
    } finally {
      for (const entity of [
        Order,
        Purchase,
        Client,
        InventoryMovement,
        Product,
        PriceList,
        Supplier,
      ]) {
        await dataSource.manager.delete(entity, scope);
      }
      await dataSource.manager.update(User, userA.id, { role_id: role.id });
    }
  });

  it('onboards a new admin as an org-less owner and reuses the same mapping', async () => {
    const subject = `identity-e2e-new-admin-${Date.now().toString(36)}`;
    const email = `New.Owner-${Date.now().toString(36)}@Example.Test`;
    const token = createAccessToken(
      subject,
      adminClientId,
      'openid vegyfresh-api',
      {
        email,
        name: 'New VegyFresh Owner',
        role: 'attacker-admin',
        permissions: ['*'],
        org_id: orgB.id,
      },
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    const profile = { name: 'New VegyFresh Owner' };
    const [first, concurrent] = await Promise.all([
      provisionAdmin(token, subject, email, profile).expect(201),
      provisionAdmin(token, subject, email, profile).expect(201),
    ]);
    const userId = (first.body as { sub: string }).sub;
    expect(concurrent.body).toMatchObject({ sub: userId });
    userIds.push(userId);

    const lookup = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(lookup.body).toMatchObject({
      user: {
        id: userId,
        email: email.toLowerCase(),
        name: 'New VegyFresh Owner',
      },
      organization: null,
      role: { name: 'owner' },
    });
    const identityRepository = dataSource.getRepository(ExternalIdentity);
    const linkedIdentity = await identityRepository.findOneBy({
      issuer,
      subject,
      identity_type: 'user',
    });
    expect(linkedIdentity).toMatchObject({
      user_id: userId,
      client_id: null,
    });
    if (linkedIdentity) externalIdentities.push(linkedIdentity.id);

    const changedClaimsToken = createAccessToken(
      subject,
      adminClientId,
      'openid vegyfresh-api',
      { email: 'changed@example.test', name: 'Changed Name' },
    );
    const repeated = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${changedClaimsToken}`)
      .expect(200);
    const repeatedBody = repeated.body as AuthProfileResponse;
    expect(repeatedBody.user).toMatchObject({
      id: userId,
      email: email.toLowerCase(),
      name: 'New VegyFresh Owner',
    });

    const organization = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'New Owner Organization' })
      .expect(201);
    const createdOrganization =
      organization.body as CreatedOrganizationResponse;
    organizationIds.push(createdOrganization.id);

    const organizationProfile = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(organizationProfile.body).toMatchObject({
      user: { id: userId },
      organization: { id: createdOrganization.id },
      role: { name: 'owner' },
    });
  });

  it('rejects provisioning when the verified email belongs to an unlinked local user', async () => {
    const suffix = Date.now().toString(36);
    const existingEmail = `existing-unlinked-${suffix}@example.test`;
    const userRepository = dataSource.getRepository(User);
    const existingUser = await userRepository.save(
      userRepository.create({
        name: 'Existing Local User',
        folio: `U-E2E-EXIST-${suffix}`,
        email: existingEmail,
        role_id: role.id,
        role,
        organization_id: orgA.id,
        organization: orgA,
        avatar_url: null,
      }),
    );
    userIds.push(existingUser.id);

    const subject = `identity-e2e-email-conflict-${suffix}`;
    const token = createAccessToken(
      subject,
      adminClientId,
      'openid vegyfresh-api',
      { email: existingEmail.toUpperCase(), name: 'Unlinked Login' },
    );
    const response = await provisionAdmin(token, subject, existingEmail, {
      name: 'Unlinked Login',
    }).expect(403);

    expect(response.body).toMatchObject({ code: 'USER_NOT_LINKED' });
    expect(
      await dataSource.getRepository(ExternalIdentity).findOneBy({
        issuer,
        subject,
        identity_type: 'user',
      }),
    ).toBeNull();
    expect(
      await userRepository.findOneBy({ email: existingEmail }),
    ).toMatchObject({ id: existingUser.id });
  });

  it('allows only one concurrent admin subject to claim a normalized email', async () => {
    const suffix = Date.now().toString(36);
    const email = `Shared-Admin-${suffix}@example.test`;
    const subjects = [
      `identity-e2e-email-race-a-${suffix}`,
      `identity-e2e-email-race-b-${suffix}`,
    ];
    const tokens = subjects.map((subject, index) =>
      createAccessToken(subject, adminClientId, 'openid vegyfresh-api', {
        email: index === 0 ? email : email.toUpperCase(),
        name: `Concurrent Owner ${index + 1}`,
      }),
    );

    const responses = await Promise.all(
      tokens.map((token, index) =>
        provisionAdmin(
          token,
          subjects[index],
          index === 0 ? email : email.toUpperCase(),
          {
            name: `Concurrent Owner ${index + 1}`,
          },
        ),
      ),
    );
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 403]);

    const winner = responses.find(({ status }) => status === 201);
    const rejected = responses.find(({ status }) => status === 403);
    expect((rejected?.body as { code: string }).code).toBe('USER_NOT_LINKED');

    const profile = winner?.body as
      | { sub: string; email: string; org_id: string }
      | undefined;
    expect(profile?.email).toBe(email.toLowerCase());
    expect(profile?.org_id).toBe('');
    if (!profile) throw new Error('The winning admin profile was not returned');
    userIds.push(profile.sub);

    const identityRepository = dataSource.getRepository(ExternalIdentity);
    const linkedIdentities = await Promise.all(
      subjects.map((subject) =>
        identityRepository.findOneBy({
          issuer,
          subject,
          identity_type: 'user',
        }),
      ),
    );
    const winnerIdentity = linkedIdentities.find((identity) => identity);
    expect(linkedIdentities.filter(Boolean)).toHaveLength(1);
    if (winnerIdentity) externalIdentities.push(winnerIdentity.id);
  });

  it('rolls back the new user when saving its external identity fails', async () => {
    const suffix = Date.now().toString(36);
    const subject = `identity-e2e-rollback-${suffix}`;
    const email = `rollback-${suffix}@example.test`;
    const token = createAccessToken(
      subject,
      adminClientId,
      'openid vegyfresh-api',
      { email, name: 'Rollback User' },
    );

    try {
      await dataSource.query(`
        CREATE FUNCTION test_reject_identity_insert() RETURNS trigger
        LANGUAGE plpgsql AS $function$
        BEGIN
          IF NEW.subject LIKE 'identity-e2e-rollback-%' THEN
            RAISE EXCEPTION 'Forced E2E identity insert failure'
              USING ERRCODE = '23514';
          END IF;
          RETURN NEW;
        END;
        $function$
      `);
      await dataSource.query(`
        CREATE TRIGGER test_reject_identity_insert
        BEFORE INSERT ON external_identities
        FOR EACH ROW EXECUTE FUNCTION test_reject_identity_insert()
      `);

      await provisionAdmin(token, subject, email, {
        name: 'Rollback User',
      }).expect(500);
    } finally {
      await dataSource.query(
        'DROP TRIGGER IF EXISTS test_reject_identity_insert ON external_identities',
      );
      await dataSource.query(
        'DROP FUNCTION IF EXISTS test_reject_identity_insert()',
      );
    }

    expect(
      await dataSource.getRepository(User).findOneBy({ email }),
    ).toBeNull();
    expect(
      await dataSource.getRepository(ExternalIdentity).findOneBy({
        issuer,
        subject,
        identity_type: 'user',
      }),
    ).toBeNull();
  });

  it('requires the API audience, server credential and verified profile for provisioning', async () => {
    const subject = `identity-e2e-provisioning-${Date.now().toString(36)}`;
    const email = `${subject}@example.test`;
    const profile = { name: 'New Admin' };
    const wrongAudience = createAccessToken(
      subject,
      adminClientId,
      'openid',
      {},
      'other-api',
    );
    const token = createAccessToken(subject, adminClientId, 'openid');
    await provisionAdmin(wrongAudience, subject, email, profile).expect(401);
    await provisionAdmin(
      token,
      subject,
      email,
      profile,
      'fixture-invalid-secret',
    ).expect(401);
    await provisionAdmin(token, 'different-subject', email, profile).expect(
      401,
    );
    const unverified = await provisionAdmin(token, subject, email, {
      ...profile,
      emailVerified: false,
    }).expect(403);
    expect(unverified.body).toMatchObject({ code: 'USER_PROFILE_INCOMPLETE' });
    expect(
      await dataSource.getRepository(ExternalIdentity).findOneBy({
        issuer,
        subject,
        identity_type: 'user',
      }),
    ).toBeNull();
    expect(
      await dataSource.getRepository(User).findOneBy({ email }),
    ).toBeNull();
  });

  it('does not auto-provision a portal subject', async () => {
    const subject = `identity-e2e-unmapped-portal-${Date.now().toString(36)}`;
    const email = `unmapped-portal-${Date.now().toString(36)}@example.test`;
    const token = createAccessToken(
      subject,
      portalClientId,
      'openid vegyfresh-api vegyfresh-portal',
      { email, name: 'Unmapped Portal Client' },
    );

    await request(app.getHttpServer())
      .get('/api/v1/portal/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(
      await dataSource.getRepository(ExternalIdentity).findOneBy({
        issuer,
        subject,
        identity_type: 'portal-client',
      }),
    ).toBeNull();
    expect(
      await dataSource.getRepository(User).findOneBy({ email }),
    ).toBeNull();
  });

  it('does not expose local signup, login, or refresh endpoints', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/signup')
      .send({ name: 'New User', email: 'new@example.test', password: 'secret' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: userA.email, password: 'unused-local-password' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: 'unused-local-refresh-token' })
      .expect(404);

    await request(app.getHttpServer()).post('/api/v1/auth/logout').expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/portal/auth/login')
      .send({ email: portalClient.email, password: 'unused-local-password' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/portal/auth/refresh')
      .send({ refresh_token: 'unused-local-refresh-token' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/portal/auth/logout')
      .expect(404);
  });

  it('does not link an existing local user by email alone', async () => {
    const subject = `unmapped-${Date.now().toString(36)}`;
    const token = createAccessToken(
      subject,
      adminClientId,
      'openid vegyfresh-api',
      { email: userA.email },
    );

    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    expect(response.body).toMatchObject({
      message: 'External identity is not linked',
    });
  });

  it('isolates portal identities from admin identities', async () => {
    const adminToken = createAccessToken(
      subjectA,
      adminClientId,
      'openid vegyfresh-api',
    );

    await request(app.getHttpServer())
      .get('/api/v1/portal/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(401);
    const portalToken = createAccessToken(
      portalSubject,
      portalClientId,
      'openid',
    );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${portalToken}`)
      .expect(401);
  });

  it('loads portal profiles from the linked client and ignores token role claims', async () => {
    const token = createAccessToken(
      portalSubject,
      portalClientId,
      'openid vegyfresh-api vegyfresh-portal',
      { org_id: orgA.id, email: userA.email, role: 'admin' },
    );

    const profile = await request(app.getHttpServer())
      .get('/api/v1/portal/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(profile.body).toEqual({
      client: {
        id: portalClient.id,
        name: portalClient.name,
        email: portalClient.email,
        portalEnabled: true,
      },
    });
  });
});
