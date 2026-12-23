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

const startUpdate = (update_id: number) => ({
  update_id,
  message: {
    message_id: update_id,
    date: 0,
    chat: { id: 7, type: 'private' as const, first_name: 'Ani' },
    from: { id: 7, is_bot: false, first_name: 'Ani', username: 'ani' },
    text: '/start',
    entities: [{ type: 'bot_command' as const, offset: 0, length: 6 }],
  },
});

it('boots and answers /start through the real wiring', async () => {
  const bot = app.get<Telegraf>(getBotToken());
  bot.botInfo = { id: 1, is_bot: true, username: 'dummy_bot' } as never;
  const reply = new Promise<string>((resolve) => (replied = resolve));

  await bot.handleUpdate(startUpdate(1));

  expect(await reply).toContain('Hello **Ani**');
  const { rows } = await dummy.db.query('SELECT id, username FROM users');
  expect(rows).toEqual([{ id: '7', username: 'ani' }]);

  // A failed reply must not reject: that would stop Telegraf from polling.
  replied = () => {
    throw new Error('Telegram is down');
  };
  await expect(bot.handleUpdate(startUpdate(2))).resolves.toBeUndefined();
}, 30_000);
