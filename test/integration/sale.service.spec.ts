import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { databaseConnection } from '../../src/prisma/database';
import { PrismaService } from '../../src/prisma/prisma.service';
import { SaleService } from '../../src/sale/sale.service';

// Never the real connection settings: an in-memory Postgres is filled in below.
jest.mock('../../src/prisma/database', () => ({ databaseConnection: {} }));

let db: PGlite;
let server: PGLiteSocketServer;
let prisma: PrismaService;
let service: SaleService;

beforeAll(async () => {
  db = await PGlite.create();
  server = new PGLiteSocketServer({
    db,
    host: '127.0.0.1',
    port: 0,
    maxConnections: 10,
  });
  await server.start();
  const url = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  // Creates the tables from the contract, as Prisma would on an empty database.
  await promisify(execFile)('npx', [
    'prisma',
    'db',
    'init',
    '--db',
    url,
    '--no-advance-ref',
  ]);
  Object.assign(databaseConnection, { connectionString: url, ssl: false });
  prisma = new PrismaService();
  service = new SaleService(prisma);
}, 120_000);

afterAll(async () => {
  await prisma?.onModuleDestroy();
  await server?.stop();
  await db?.close();
});

beforeEach(async () => {
  await db.exec('TRUNCATE posts, users RESTART IDENTITY');
  await service.createOrUpdateUser('1', 'ani', 'Ani', 'A');
  await service.createOrUpdateUser('2', 'budi', 'Budi', 'B');
});

const add = (user_id: string, post: string, is_enabled = true) =>
  service.addSale({
    user_id,
    post,
    is_enabled,
    is_deleted: false,
    created_at: new Date(),
    updated_at: new Date(),
  });

const posts = async (user_id: string) =>
  (await service.getSalesSortedByText(user_id)).map((p) => [
    p.post,
    p.is_enabled,
  ]);

it('updates an existing user instead of duplicating it', async () => {
  await service.createOrUpdateUser('1', 'ani2', 'Ani', 'A');
  const { rows } = await db.query('SELECT username FROM users WHERE id = $1', [
    '1',
  ]);
  expect(rows).toEqual([{ username: 'ani2' }]);
});

it('sets and clears a phone number', async () => {
  await service.editPhone('1', '0800');
  expect(await service.getPhone('1')).toEqual({ phone: '0800' });
  await service.editPhone('1', null);
  expect(await service.getPhone('1')).toEqual({ phone: null });
  expect(await service.getPhone('404')).toBeNull();
});

it('lists only the own sales, sorted by text', async () => {
  await add('1', 'b');
  await add('1', 'a', false);
  await add('2', 'c');
  expect(await posts('1')).toEqual([
    ['a', false],
    ['b', true],
  ]);
});

it('edits, toggles and deletes only for the owner', async () => {
  await add('1', 'a');
  const [{ id }] = await service.getSalesSortedByText('1');

  await service.editSale(id, '2', 'hijack');
  await service.toggleSale(id, '2', false);
  await service.deleteSale(id, '2');
  expect(await posts('1')).toEqual([['a', true]]);

  await service.editSale(id, '1', 'z');
  await service.toggleSale(id, '1', false);
  expect(await service.getSale(id)).toEqual({ post: 'z' });
  expect(await posts('1')).toEqual([['z', false]]);

  await service.deleteSale(id, '1');
  expect(await posts('1')).toEqual([]);
});

it('schedules only enabled, undeleted sales, ordered by name and text', async () => {
  await add('2', 'y');
  await add('1', 'b');
  await add('1', 'a');
  await add('1', 'off', false);
  await add('1', 'gone');
  const gone = (await service.getSalesSortedByText('1')).find(
    (p) => p.post === 'gone',
  )!;
  await service.deleteSale(gone.id, '1');
  await service.createOrUpdateUser('3', 'c', 'Cici', 'C'); // no sales

  const users = await service.getUsersWithScheduledSales();
  expect(users.map((u) => [u.first_name, u.posts.map((p) => p.post)])).toEqual([
    ['Ani', ['a', 'b']],
    ['Budi', ['y']],
  ]);
});

it('disables every enabled post on reset', async () => {
  await add('1', 'a');
  await add('2', 'b');
  await service.disableAllEnabledPosts();
  expect(await posts('1')).toEqual([['a', false]]);
  expect(await posts('2')).toEqual([['b', false]]);
  expect(await service.getUsersWithScheduledSales()).toEqual([]);
});
