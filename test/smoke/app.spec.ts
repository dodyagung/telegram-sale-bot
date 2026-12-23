import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getBotToken } from 'nestjs-telegraf';
import { Telegraf, Telegram } from 'telegraf';
import { databaseConnection } from '../../src/prisma/database';
import { startDummyDb } from '../dummy-db';

jest.mock('../../src/prisma/database', () => ({ databaseConnection: {} }));
// Plain replies: loading the real module here would break common.spec.ts
// (see scene.spec.ts). Its rendering is covered there.
jest.mock('../../src/sale/sale.common', () => ({
  isAllowedToStart: () => true,
  leaveScene: jest.fn(),
  sendMessageWithKeyboard: (ctx: any, message: string) => ctx.reply(message),
}));

let dummy: Awaited<ReturnType<typeof startDummyDb>>;
let app: INestApplication;
let replied: (text: string) => void;

beforeAll(async () => {
  // No network: the bot never polls, and every Telegram call is answered here.
  jest.spyOn(Telegraf.prototype, 'launch').mockResolvedValue();
  jest
    .spyOn(Telegram.prototype, 'callApi')
    .mockImplementation(async (method: string, payload: any) => {
      if (method === 'sendMessage') replied(payload.text);
      return { status: 'member', title: 'Jualan' } as never;
    });

  dummy = await startDummyDb();
  Object.assign(databaseConnection, {
    connectionString: dummy.url,
    ssl: false,
    idleTimeoutMillis: 100,
  });
  // Required only now: AppModule opens its session pool when it is loaded.
  const { AppModule } = jest.requireActual<
    typeof import('../../src/app.module')
  >('../../src/app.module');
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = await module.createNestApplication().init();
}, 120_000);

afterAll(async () => {
  await app?.close();
  await new Promise((resolve) => setTimeout(resolve, 300)); // idle pool closes
  await dummy?.stop();
});

it('boots and answers /start through the real wiring', async () => {
  const bot = app.get<Telegraf>(getBotToken());
  bot.botInfo = { id: 1, is_bot: true, username: 'dummy_bot' } as never;
  const reply = new Promise<string>((resolve) => (replied = resolve));
  const from = { id: 7, is_bot: false, first_name: 'Ani', username: 'ani' };

  await bot.handleUpdate({
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: 7, type: 'private', first_name: 'Ani' },
      from,
      text: '/start',
      entities: [{ type: 'bot_command', offset: 0, length: 6 }],
    },
  });

  expect(await reply).toContain('Hello **Ani**');
  // The scene saves the user without awaiting, so the reply can arrive first.
  let rows: unknown[] = [];
  while (rows.length === 0) {
    ({ rows } = await dummy.db.query('SELECT id, username FROM users'));
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  expect(rows).toEqual([{ id: '7', username: 'ani' }]);
}, 30_000);
