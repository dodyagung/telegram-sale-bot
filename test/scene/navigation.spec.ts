import { AboutScene } from '../../src/sale/scene/about.scene';
import { TutorialScene } from '../../src/sale/scene/tutorial.scene';
import { WelcomeScene } from '../../src/sale/scene/welcome.scene';
import { ProfileScene } from '../../src/sale/scene/profile/profile.scene';
import { PhoneEditScene } from '../../src/sale/scene/profile/phone/phone_edit.scene';
import { PhoneDeleteScene } from '../../src/sale/scene/profile/phone/phone_delete.scene';
import { SaleScene } from '../../src/sale/scene/sale/sale.scene';
import { SaleAddScene } from '../../src/sale/scene/sale/sale_add.scene';
import { SaleEditScene } from '../../src/sale/scene/sale/sale_edit.scene';
import { SaleEditConfirmScene } from '../../src/sale/scene/sale/sale_edit_confirm.scene';
import { SaleDeleteScene } from '../../src/sale/scene/sale/sale_delete.scene';
import { SaleDeleteConfirmScene } from '../../src/sale/scene/sale/sale_delete_confirm.scene';
import { SaleToggleScene } from '../../src/sale/scene/sale/sale_toggle.scene';
import { SaleUpdate } from '../../src/sale/sale.update';
import * as common from '../../src/sale/sale.common';

// A factory, for the reason given in scene.spec.ts.
jest.mock('../../src/sale/sale.common', () => ({
  isAllowedToStart: jest.fn(),
  leaveScene: jest.fn(),
  sendMessageWithKeyboard: jest.fn(),
  sendMessageWithoutKeyboard: jest.fn(),
}));

const ctx = (state: object = {}, match?: string[]) =>
  ({
    from: { id: 7, first_name: 'Ani' },
    match,
    scene: { state, enter: jest.fn() },
    telegram: {
      getChatMember: jest.fn().mockResolvedValue({ status: 'member' }),
      getChat: jest.fn().mockResolvedValue({ title: 'Jualan' }),
    },
  }) as any;

const sent = () => jest.mocked(common.sendMessageWithKeyboard).mock.calls[0];
const buttons = () =>
  sent()[2]
    .flat()
    .map((b: any) => b.callback_data);

beforeEach(() => jest.clearAllMocks());

it.each([
  [AboutScene, 'onBack', 'WELCOME_SCENE'],
  [TutorialScene, 'onBack', 'WELCOME_SCENE'],
  [ProfileScene, 'onBack', 'WELCOME_SCENE'],
  [ProfileScene, 'onPhoneEdit', 'PHONE_EDIT_SCENE'],
  [ProfileScene, 'onPhoneDelete', 'PHONE_DELETE_SCENE'],
  [PhoneEditScene, 'onBack', 'PROFILE_SCENE'],
  [PhoneDeleteScene, 'onBack', 'PROFILE_SCENE'],
  [WelcomeScene, 'onSaleAction', 'SALE_SCENE'],
  [WelcomeScene, 'onProfileAction', 'PROFILE_SCENE'],
  [WelcomeScene, 'onTutorialAction', 'TUTORIAL_SCENE'],
  [WelcomeScene, 'onAboutAction', 'ABOUT_SCENE'],
  [SaleScene, 'onBack', 'WELCOME_SCENE'],
  [SaleScene, 'onAdd', 'SALE_ADD_SCENE'],
  [SaleScene, 'onEdit', 'SALE_EDIT_SCENE'],
  [SaleScene, 'onTOggle', 'SALE_TOGGLE_SCENE'],
  [SaleScene, 'onDelete', 'SALE_DELETE_SCENE'],
  [SaleAddScene, 'onBack', 'SALE_SCENE'],
  [SaleEditScene, 'onBack', 'SALE_SCENE'],
  [SaleDeleteScene, 'onBack', 'SALE_SCENE'],
  [SaleToggleScene, 'onBack', 'SALE_SCENE'],
  [SaleEditConfirmScene, 'onBack', 'SALE_EDIT_SCENE'],
  [SaleDeleteConfirmScene, 'onBack', 'SALE_DELETE_SCENE'],
])('%p %s goes to %s', async (Scene: any, method, target) => {
  const c = ctx();
  await new Scene()[method](c);
  expect(c.scene.enter.mock.calls[0][0]).toBe(target);
});

const SCENES: any[] = [
  AboutScene,
  TutorialScene,
  ProfileScene,
  PhoneEditScene,
  PhoneDeleteScene,
  SaleScene,
  SaleAddScene,
  SaleEditScene,
  SaleDeleteScene,
  SaleToggleScene,
  SaleEditConfirmScene,
  SaleDeleteConfirmScene,
];

it.each(SCENES.filter((s) => s.prototype.onStart))(
  '%p returns to welcome on /start',
  async (Scene) => {
    const c = ctx();
    await new Scene().onStart(c);
    expect(c.scene.enter).toHaveBeenCalledWith('WELCOME_SCENE');
  },
);

// Scenes that take typed input are covered in scene.spec.ts instead.
it.each([
  AboutScene,
  TutorialScene,
  WelcomeScene,
  ProfileScene,
  PhoneDeleteScene,
  SaleScene,
  SaleEditScene,
  SaleDeleteScene,
  SaleToggleScene,
  SaleDeleteConfirmScene,
] as any[])('%p leaves on unexpected text', async (Scene) => {
  const c = ctx();
  await new Scene().onFallback(c);
  expect(common.leaveScene).toHaveBeenCalledWith(c);
});

it.each([
  [AboutScene, 'About'],
  [TutorialScene, 'Tutorial'],
  [SaleAddScene, 'Add'],
  [PhoneEditScene, 'Edit Phone'],
])('%p shows its screen', async (Scene: any, title) => {
  await new Scene().onSceneEnter(ctx({ phone: '0800' }));
  expect(sent()[1]).toContain(title);
  expect(buttons()).toEqual(['back']);
});

it.each([
  [SaleEditScene, 'edit-sale-3'],
  [SaleDeleteScene, 'delete-sale-3'],
  [SaleToggleScene, 'toggle-sale-3-true'],
])('%p lists one button per sale', async (Scene: any, data) => {
  const service = {
    getSalesSortedByText: jest
      .fn()
      .mockResolvedValue([{ id: 3, post: 'a', is_enabled: true }]),
  };
  await new Scene(service).onSceneEnter(ctx());
  expect(service.getSalesSortedByText).toHaveBeenCalledWith('7');
  expect(buttons()).toEqual([data, 'back']);
});

it.each([
  [SaleEditScene, 'onSaleEdit', 'SALE_EDIT_CONFIRM_SCENE'],
  [SaleDeleteScene, 'onSaleDelete', 'SALE_DELETE_CONFIRM_SCENE'],
])('%p passes the chosen sale on', async (Scene: any, method, target) => {
  const c = ctx({}, ['', '3']);
  await new Scene()[method](c);
  expect(c.scene.enter).toHaveBeenCalledWith(target, { id: 3 });
});

it.each([SaleEditConfirmScene, SaleDeleteConfirmScene])(
  '%p shows the current text',
  async (Scene: any) => {
    const service = { getSale: jest.fn().mockResolvedValue({ post: 'kue' }) };
    await new Scene(service).onSceneEnter(ctx({ id: 3 }));
    expect(service.getSale).toHaveBeenCalledWith(3);
    expect(sent()[1]).toContain('kue');
  },
);

it('asks before deleting a phone number', async () => {
  await new PhoneDeleteScene({} as any).onSceneEnter(ctx({ phone: '0800' }));
  expect(sent()[1]).toContain('0800');
  expect(buttons()).toEqual(['phone-delete-confirm', 'back']);
});

it.each([
  ['0800', ['phone_edit', 'phone_delete', 'back']],
  [null, ['phone_edit', 'back']],
])('offers phone actions for phone %p', async (phone, expected) => {
  const service = { getPhone: jest.fn().mockResolvedValue({ phone }) };
  await new ProfileScene(service as any).onSceneEnter(ctx());
  expect(buttons()).toEqual(expected);
});

it.each([
  ['member', 'Yes'],
  ['left', 'No'],
])('welcomes and saves a user who is %s', async (status, joined) => {
  const service = { createOrUpdateUser: jest.fn() };
  const c = ctx();
  c.telegram.getChatMember.mockResolvedValue({ status });
  await new WelcomeScene(service as any).onSceneEnter(c, 'ani', 'Ani', 'A');
  expect(service.createOrUpdateUser).toHaveBeenCalledWith(
    '7',
    'ani',
    'Ani',
    'A',
  );
  expect(sent()[1]).toContain(`Joined : \`${joined}\``);
});

it('starts the bot only in a private chat', async () => {
  const update = new SaleUpdate({} as any, {} as any);
  jest.mocked(common.isAllowedToStart).mockReturnValueOnce(true);
  const c = ctx();
  await update.onStart(c);
  expect(c.scene.enter).toHaveBeenCalledWith('WELCOME_SCENE');
  await update.onStart(c);
  await update.onFallback(c);
  expect(common.leaveScene).toHaveBeenCalledTimes(2);
});
