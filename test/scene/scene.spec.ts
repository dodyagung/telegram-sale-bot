import { SaleScene } from '../../src/sale/scene/sale/sale.scene';
import { SaleAddScene } from '../../src/sale/scene/sale/sale_add.scene';
import { SaleEditConfirmScene } from '../../src/sale/scene/sale/sale_edit_confirm.scene';
import { SaleToggleScene } from '../../src/sale/scene/sale/sale_toggle.scene';
import { SaleDeleteConfirmScene } from '../../src/sale/scene/sale/sale_delete_confirm.scene';
import { PhoneEditScene } from '../../src/sale/scene/profile/phone/phone_edit.scene';
import { PhoneDeleteScene } from '../../src/sale/scene/profile/phone/phone_delete.scene';
import * as common from '../../src/sale/sale.common';

// A factory keeps the real module unloaded: its native import() is cached by V8
// across suites in one worker and would break common.spec.ts.
jest.mock('../../src/sale/sale.common', () => ({
  leaveScene: jest.fn(),
  sendMessageWithKeyboard: jest.fn(),
  sendMessageWithoutKeyboard: jest.fn(),
}));

const service = {
  addSale: jest.fn(),
  editSale: jest.fn(),
  toggleSale: jest.fn(),
  deleteSale: jest.fn(),
  editPhone: jest.fn(),
  getSalesSortedByText: jest.fn(),
} as any;

const ctx = (state: object = {}, match?: string[]) =>
  ({
    from: { id: 7 },
    match,
    scene: { state, enter: jest.fn(), reenter: jest.fn() },
  }) as any;

beforeEach(() => jest.clearAllMocks());

it('summarises sales and offers edit buttons only when there are any', async () => {
  service.getSalesSortedByText.mockResolvedValueOnce([
    { id: 1, post: 'a', is_enabled: true },
    { id: 2, post: 'b', is_enabled: false },
  ]);
  await new SaleScene(service).onSceneEnter(ctx());
  service.getSalesSortedByText.mockResolvedValueOnce([]);
  await new SaleScene(service).onSceneEnter(ctx());

  const [full, empty] = jest.mocked(common.sendMessageWithKeyboard).mock.calls;
  expect(full[1]).toContain('Enabled : `1`');
  expect(full[1]).toContain('Total : `2`');
  expect(full[2]).toHaveLength(4);
  expect(empty[2]).toHaveLength(2);
});

it('adds a typed sale as enabled', async () => {
  const c = ctx();
  await new SaleAddScene(service).onFallback(c, { text: 'kue' });
  expect(service.addSale).toHaveBeenCalledWith(
    expect.objectContaining({
      user_id: '7',
      post: 'kue',
      is_enabled: true,
      is_deleted: false,
    }),
  );
  expect(c.scene.enter).toHaveBeenCalledWith('SALE_SCENE', {
    edit_message: false,
  });
});

it('edits the selected sale as the sender', async () => {
  await new SaleEditConfirmScene(service).onFallback(ctx({ id: 3 }), {
    text: 'new',
  });
  expect(service.editSale).toHaveBeenCalledWith(3, '7', 'new');
});

it('flips the toggled sale', async () => {
  const c = ctx({}, ['', '3', 'true']);
  await new SaleToggleScene(service).onSaleToggle(c);
  expect(service.toggleSale).toHaveBeenCalledWith(3, '7', false);
  expect(c.scene.reenter).toHaveBeenCalled();
});

it('deletes the confirmed sale as the sender', async () => {
  await new SaleDeleteConfirmScene(service).onSaleDeleteConfirm(
    ctx({}, ['', '3']),
  );
  expect(service.deleteSale).toHaveBeenCalledWith(3, '7');
});

it('saves and removes the phone number', async () => {
  await new PhoneEditScene(service).onFallback(ctx(), { text: '0800' });
  await new PhoneDeleteScene(service).onPhoneDeleteConfirm(ctx());
  expect(service.editPhone.mock.calls).toEqual([
    ['7', '0800'],
    ['7', null],
  ]);
});
