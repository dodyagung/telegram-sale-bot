import { SaleUpdate } from '../../src/sale/sale.update';
import { sendMessageToGroup } from '../../src/sale/sale.common';

jest.mock('../../src/sale/sale.common', () => ({
  sendMessageToGroup: jest.fn(),
}));

const DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
// 20 December 2026 is a Sunday; noon in Jakarta.
const at = (offset: number) => new Date(Date.UTC(2026, 11, 20 + offset, 5));

const user = (first_name: string, ...posts: string[]) => ({
  id: '1',
  first_name,
  last_name: null,
  phone: null,
  posts: posts.map((post) => ({ post })),
});

function load(saleDay: string) {
  process.env.TELEGRAM_SALE_DAY = saleDay;
  let Update!: typeof SaleUpdate;
  let send!: jest.Mock;
  jest.isolateModules(() => {
    Update = jest.requireActual('../../src/sale/sale.update').SaleUpdate;
    send = jest.requireMock('../../src/sale/sale.common').sendMessageToGroup;
  });
  const service = {
    getUsersWithScheduledSales: jest.fn().mockResolvedValue([]),
    disableAllEnabledPosts: jest.fn(),
  };
  const update = new Update(service as never, { telegram: {} } as never);
  return { update, service, send };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(sendMessageToGroup).mockClear();
});
afterEach(() => jest.useRealTimers());

describe.each(DAYS)('sale day %s', (saleDay) => {
  const weekday = DAYS.indexOf(saleDay);

  it('announces only on the sale day', async () => {
    const { update, service } = load(saleDay);
    for (let offset = 0; offset < 7; offset++) {
      jest.setSystemTime(at(offset));
      service.getUsersWithScheduledSales.mockClear();
      await update.saleDayScheduler();
      expect(service.getUsersWithScheduledSales).toHaveBeenCalledTimes(
        offset === weekday ? 1 : 0,
      );
    }
  });

  it('disables posts only on the day after the sale day', async () => {
    const { update, service } = load(saleDay);
    for (let offset = 0; offset < 7; offset++) {
      jest.setSystemTime(at(offset));
      service.disableAllEnabledPosts.mockClear();
      await update.resetDayScheduler();
      expect(service.disableAllEnabledPosts).toHaveBeenCalledTimes(
        offset === (weekday + 1) % 7 ? 1 : 0,
      );
    }
  });
});

describe('group announcement', () => {
  beforeEach(() => jest.setSystemTime(at(5))); // Friday

  it('lists each user with flattened posts', async () => {
    const { update, service, send } = load('friday');
    service.getUsersWithScheduledSales.mockResolvedValue([
      user('Ani', 'kue\nbasah', 'teh'),
    ]);
    await update.saleDayScheduler();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][2]).toContain(
      '💰 [Ani](tg://user?id=1) \n├ kue basah\n└ teh\n',
    );
  });

  it('splits long announcements below the Telegram limit', async () => {
    const { update, service, send } = load('friday');
    service.getUsersWithScheduledSales.mockResolvedValue(
      ['a', 'b', 'c', 'd'].map((name) => user(name, 'x'.repeat(1500))),
    );
    await update.saleDayScheduler();
    expect(send.mock.calls.length).toBeGreaterThan(1);
    for (const call of send.mock.calls) {
      expect(call[2].length).toBeLessThan(4000);
    }
  });
});

describe('error handling', () => {
  beforeEach(() => jest.setSystemTime(at(5))); // Friday

  it('still sends the other messages when Telegram rejects one', async () => {
    const { update, service, send } = load('friday');
    service.getUsersWithScheduledSales.mockResolvedValue(
      ['a', 'b', 'c'].map((name) => user(name, 'x'.repeat(2500))),
    );
    send.mockRejectedValueOnce(new Error('Bad Request'));
    await expect(update.saleDayScheduler()).resolves.toBeUndefined();
    expect(send.mock.calls.length).toBeGreaterThan(1);
  });

  it('registers a handler so one failed update does not stop the bot', () => {
    const bot = { catch: jest.fn() };
    new (load('friday').update.constructor as typeof SaleUpdate)(
      {} as never,
      bot as never,
    ).onModuleInit();
    expect(bot.catch).toHaveBeenCalledWith(expect.any(Function));
    expect(() => bot.catch.mock.calls[0][0](new Error('boom'))).not.toThrow();
  });
});
