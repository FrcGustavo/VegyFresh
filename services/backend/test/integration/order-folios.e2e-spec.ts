import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { entityPaths, migrationPaths } from '../../src/database/discovery';
import { FoliosService } from '../../src/folios/folios.service';
import { OrdersService } from '../../src/orders/orders.service';
import { Order, OrderOrigin } from '../../src/orders/entities/order.entity';
import { OrderItem } from '../../src/orders/entities/order-item.entity';
import { Client } from '../../src/clients/entities/client.entity';
import { User } from '../../src/users/entities/user.entity';
import { Product } from '../../src/catalog/products/entities/product.entity';

const integration =
  process.env.IDENTITY_TEST_HOST === 'identity-db' ? describe : describe.skip;

integration('Order folios (PostgreSQL)', () => {
  let db: DataSource;
  let service: OrdersService;
  const org = randomUUID();
  const client = randomUUID();
  const user = randomUUID();
  const product = randomUUID();
  const supplier = randomUUID();
  const role = randomUUID();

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
      'INSERT INTO organizations (id, folio, name, order_folio_prefix) VALUES ($1, $2, $3, $4)',
      [org, `OT-${org}`, 'Order folio test', 'O'],
    );
    await db.query(
      'INSERT INTO suppliers (id, organization_id, folio, name) VALUES ($1, $2, $3, $4)',
      [supplier, org, 'S0001', 'Supplier'],
    );
    await db.query(
      'INSERT INTO clients (id, organization_id, folio, name, phone_number) VALUES ($1, $2, $3, $4, $5)',
      [client, org, 'C0001', 'Client', '5550000'],
    );
    await db.query('INSERT INTO roles (id, name) VALUES ($1, $2)', [
      role,
      `order-${role}`,
    ]);
    await db.query(
      'INSERT INTO users (id, organization_id, role_id, folio, name, email) VALUES ($1, $2, $3, $4, $5, $6)',
      [user, org, role, 'U0001', 'User', `${user}@example.test`],
    );
    await db.query(
      'INSERT INTO products (id, organization_id, supplier_id, folio, name) VALUES ($1, $2, $3, $4, $5)',
      [product, org, supplier, 'P0001', 'Product'],
    );
    service = new OrdersService(
      db.getRepository(Order),
      db.getRepository(OrderItem),
      db.getRepository(Client),
      db.getRepository(User),
      db.getRepository(Product),
      new FoliosService(db),
    );
  });

  afterAll(async () => {
    if (!db?.isInitialized) return;
    await db.query(
      'DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE organization_id = $1)',
      [org],
    );
    for (const table of [
      'orders',
      'products',
      'clients',
      'users',
      'suppliers',
      'organizations',
    ]) {
      await db.query(
        `DELETE FROM ${table} WHERE ${table === 'organizations' ? 'id' : 'organization_id'} = $1`,
        [org],
      );
    }
    await db.query('DELETE FROM roles WHERE id = $1', [role]);
    await db.destroy();
  });

  it('allocates distinct folios for concurrent orders after existing folios', async () => {
    await db.query(
      'INSERT INTO orders (organization_id, client_id, user_id, total_amount, folio, origin) VALUES ($1, $2, $3, $4, $5, $6)',
      [org, client, user, 1, 'O0002', OrderOrigin.ADMIN],
    );
    const input = {
      client_id: client,
      user_id: user,
      origin: OrderOrigin.ADMIN,
      items: [{ product_id: product, quantity: 1, unit_price: 1 }],
    };
    const orders = await Promise.all(
      Array.from({ length: 8 }, () => service.create(input, org)),
    );
    expect(orders.map((order) => order.folio).sort()).toEqual(
      Array.from({ length: 8 }, (_, i) => `O${String(i + 3).padStart(4, '0')}`),
    );
    expect(
      await db.getRepository(Order).countBy({ organization_id: org }),
    ).toBe(9);
  });
});
