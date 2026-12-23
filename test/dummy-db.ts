import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// An in-memory Postgres with the tables created from the contract.
export async function startDummyDb() {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({
    db,
    host: '127.0.0.1',
    port: 0,
    maxConnections: 10,
  });
  await server.start();
  const url = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  await promisify(execFile)('npx', [
    'prisma',
    'db',
    'init',
    '--db',
    url,
    '--no-advance-ref',
  ]);
  const stop = async () => {
    await server.stop();
    await db.close();
  };
  return { db, url, stop };
}
