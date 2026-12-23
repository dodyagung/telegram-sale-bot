import {
  isAllowedToStart,
  leaveScene,
  sendMessageWithKeyboard,
} from '../../src/sale/sale.common';

const ctx = (type: string) =>
  ({
    message: { chat: { type } },
    reply: jest.fn(),
    editMessageText: jest.fn(),
    scene: { leave: jest.fn() },
  }) as any;

it('allows /start only in a private chat', () => {
  expect(isAllowedToStart(ctx('private'))).toBe(true);
  expect(isAllowedToStart(ctx('group'))).toBe(false);
});

it('renders markdown as Telegram HTML', async () => {
  const c = ctx('private');
  await sendMessageWithKeyboard(c, '**bold** _it_', []);
  expect(c.reply.mock.calls[0][0]).toBe('<strong>bold</strong> <em>it</em>');
  expect(c.reply.mock.calls[0][1].parse_mode).toBe('HTML');
});

it('edits the message when answering a button', async () => {
  const c = { ...ctx('private'), callbackQuery: {} };
  await sendMessageWithKeyboard(c, 'hi', []);
  expect(c.editMessageText).toHaveBeenCalled();
  expect(c.reply).not.toHaveBeenCalled();
});

it.each([
  ['private', 'Wrong input'],
  ['group', 'from inside a group'],
])(
  'leaves the scene with the right message in a %s chat',
  async (type, text) => {
    const c = ctx(type);
    const replied = new Promise<string>((resolve) =>
      c.reply.mockImplementation(resolve),
    );
    leaveScene(c);
    expect(await replied).toContain(text);
    expect(c.scene.leave).toHaveBeenCalled();
  },
);
