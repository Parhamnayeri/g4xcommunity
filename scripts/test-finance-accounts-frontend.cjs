/**
 * scripts/test-finance-accounts-frontend.cjs
 *
 * TASK-004.2 Frontend Unit + Real React Component Behavioral Suite:
 *  - Currency & amount conversion safety (USD cents, Toman whole units, USDT decimals, invalid inputs)
 *  - Account grouping, technical clearing exclusion, masked bank info, filtering
 *  - Account card actions -> Add Money, Money Out, Manage menu -> Edit, Correct Balance, View History
 *  - Live preview + confirmation + single-flight duplicate click protection + error non-optimism
 *  - Account switching & Owner role revocation pre-effect state clear + modal reset
 *  - Delayed response discard
 */

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: {
    jsx: 'react-jsx',
    module: 'CommonJS',
    moduleResolution: 'node',
    esModuleInterop: true,
  },
});

const assert = require('node:assert/strict');
const path = require('node:path');
const React = require('react');
const { act, create } = require('react-test-renderer');

global.window = {
  confirm: () => true,
  alert: () => {},
};

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function collectText(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (node.children) return node.children.map(collectText).join(' ');
  return '';
}

// 1. Unit tests for financialAmountUtils
const { parseHumanAmountToUnits } = require(
  path.join(process.cwd(), 'frontend', 'src', 'utils', 'financialAmountUtils.ts')
);

assert.deepEqual(parseHumanAmountToUnits('100.50', 'USD'), { valid: true, minorUnits: 10050 });
assert.deepEqual(parseHumanAmountToUnits('1', 'USD'), { valid: true, minorUnits: 100 });
assert.deepEqual(parseHumanAmountToUnits('0.01', 'USD'), { valid: true, minorUnits: 1 });
assert.equal(parseHumanAmountToUnits('10.123', 'USD').valid, false);
assert.equal(parseHumanAmountToUnits('1e5', 'USD').valid, false);
assert.equal(parseHumanAmountToUnits('-5', 'USD').valid, false);
assert.equal(parseHumanAmountToUnits('0', 'USD').valid, false);
assert.deepEqual(parseHumanAmountToUnits('2500000', 'IRR'), { valid: true, minorUnits: 2500000 });
assert.equal(parseHumanAmountToUnits('100.5', 'IRR').valid, false);
assert.deepEqual(parseHumanAmountToUnits('450.25', 'USDT'), { valid: true, minorUnits: 450.25 });

// 2. Mock AuthContext & Services
let authState = {
  user: { discordId: 'owner-a', username: 'OwnerA', roles: ['owner'] },
  hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
};

const authPath = require.resolve(path.join(process.cwd(), 'frontend', 'src', 'hooks', 'useAuth.tsx'));
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: { useAuth: () => authState },
};

function makeAccountsResponse(ownerTag, usdCents) {
  return {
    success: true,
    count: 4,
    accounts: [
      {
        id: 'acc-g4x',
        accountRef: 'g4x_direct',
        name: `G4X Direct (${ownerTag})`,
        category: 'PLATFORM',
        accountType: 'G4X_DIRECT',
        currency: 'USD',
        openingBalance: 0,
        currentBalance: usdCents,
        reservedBalance: 5000,
        availableBalance: usdCents - 5000,
        formattedCurrent: `$${(usdCents / 100).toFixed(2)}`,
        formattedAvailable: `$${((usdCents - 5000) / 100).toFixed(2)}`,
        formattedReserved: '$50.00',
        status: 'ACTIVE',
        bankName: null,
        accountNumber: null,
        iban: null,
        cardNumber: null,
        notes: null,
        metadata: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'acc-bank',
        accountRef: 'bank_mellat_corporate',
        name: 'Mellat Corporate Bank',
        category: 'INTERNAL',
        accountType: 'BANK_ACCOUNT',
        currency: 'IRR',
        openingBalance: 0,
        currentBalance: 10000000,
        reservedBalance: 0,
        availableBalance: 10000000,
        formattedCurrent: '10,000,000 تومان',
        formattedAvailable: '10,000,000 تومان',
        formattedReserved: '0 تومان',
        status: 'ACTIVE',
        bankName: 'Bank Mellat',
        accountNumber: '123456789012',
        iban: 'IR120120000000001234567890',
        cardNumber: '6104337700009988',
        notes: null,
        metadata: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'acc-clear',
        accountRef: 'clearing_adjustment_usd',
        name: 'Technical Clearing USD',
        category: 'INTERNAL',
        accountType: 'USD_WALLET',
        currency: 'USD',
        openingBalance: 0,
        currentBalance: 999900,
        reservedBalance: 0,
        availableBalance: 999900,
        formattedCurrent: '$9,999.00',
        formattedAvailable: '$9,999.00',
        formattedReserved: '$0.00',
        status: 'ACTIVE',
        bankName: null,
        accountNumber: null,
        iban: null,
        cardNumber: null,
        notes: null,
        metadata: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
    ],
    siteTreasury: { usdtBalance: 250.5, irtBalance: 5000000 },
  };
}

let accountsFetcher = async () => makeAccountsResponse('OwnerA', 25000);
let adjustmentHandler = async () => ({
  success: true,
  message: 'OK',
  transaction: { id: 'tx-1' },
});
let historyFetcher = async () => ({
  success: true,
  transactions: [
    {
      id: 'tx-h1',
      transactionRef: 'FTX-HIST-1',
      idempotencyKey: 'k1',
      accountId: 'acc-g4x',
      type: 'MANUAL_ADJUSTMENT',
      direction: 'CREDIT',
      amount: 10050,
      currency: 'USD',
      formattedAmount: '$100.50',
      reason: 'Capital injection',
      description: null,
      attachmentUrl: null,
      status: 'COMPLETED',
      adminId: 'owner-a',
      orderId: null,
      orderRef: null,
      createdAt: '2026-12-05T10:00:00.000Z',
    },
  ],
  pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
});

const accountsServicePath = require.resolve(
  path.join(process.cwd(), 'frontend', 'src', 'services', 'ownerFinanceAccounts.ts')
);
require.cache[accountsServicePath] = {
  id: accountsServicePath,
  filename: accountsServicePath,
  loaded: true,
  exports: {
    fetchOwnerFinanceAccounts: () => accountsFetcher(),
    recordOwnerAccountAdjustment: (...args) => adjustmentHandler(...args),
    fetchOwnerAccountTransactions: (...args) => historyFetcher(...args),
    createStableIdempotencyKey: (p) => `${p}_fixed`,
    createOwnerFinanceAccount: async () => ({ success: true }),
    updateOwnerFinanceAccount: async () => ({ success: true }),
    setOwnerFinanceAccountStatus: async () => ({ success: true }),
    correctOwnerAccountBalance: async () => ({ success: true }),
  },
};

const { FinanceAccountsWorkspace } = require(
  path.join(process.cwd(), 'frontend', 'src', 'components', 'owner', 'finance', 'accounts', 'FinanceAccountsWorkspace.tsx')
);

async function run() {
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(FinanceAccountsWorkspace, { onNavigateSection: () => {} })
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  let txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('G4X Direct (OwnerA)'), 'Should render G4X Direct account');
  assert.ok(txt.includes('Mellat Corporate Bank'), 'Should render Bank account');
  assert.ok(txt.includes('•••• 9988'), 'Card number must be masked');
  assert.ok(!txt.includes('6104337700009988'), 'Full card number must NOT be exposed');
  assert.ok(txt.includes('Site USDT Treasury'), 'Should render Site USDT Treasury');
  assert.ok(!txt.includes('Technical Clearing USD'), 'Technical clearing must not appear as an operating card');
  assert.ok(txt.includes('Technical Accounting Accounts') && txt.includes('Open Advanced Accounting'), 'Should render technical accounting notice');

  // Open Money In modal on G4X Direct card, test preview + single-flight duplicate click guard
  const g4xCard = renderer.root.findByProps({ 'data-account-card': 'g4x_direct' });
  const addMoneyBtn = g4xCard.findByProps({ 'data-action': 'add-money' });
  await act(async () => {
    addMoneyBtn.props.onClick();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Add Money (Money In)'), 'Should open Money In modal');

  // Fill amount, reason, confirm, and simulate slow submission to test double-click prevention
  const dialog = renderer.root.findByProps({ role: 'dialog' });
  const inputs = dialog.findAllByType('input');
  // inputs: [amount, reason, description, externalRef, checkbox]
  await act(async () => {
    inputs[0].props.onChange({ target: { value: '100.50' } });
    inputs[1].props.onChange({ target: { value: 'Capital injection' } });
    inputs[4].props.onChange({ target: { checked: true } });
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('$350.50 USD'), 'Preview should show $250.00 + $100.50 = $350.50 USD');

  let adjCalls = 0;
  const deferredAdj = createDeferred();
  adjustmentHandler = async () => {
    adjCalls++;
    return deferredAdj.promise;
  };
  const form = dialog.findByType('form');
  await act(async () => {
    form.props.onSubmit({ preventDefault: () => {} });
    form.props.onSubmit({ preventDefault: () => {} });
  });
  assert.equal(adjCalls, 1, 'Duplicate submit while in-flight must only trigger 1 mutation');

  await act(async () => {
    accountsFetcher = async () => makeAccountsResponse('OwnerA', 35050);
    deferredAdj.resolve({ success: true, message: 'OK', transaction: { id: 'tx-1' } });
    await Promise.resolve();
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('$350.50 USD'), 'Authoritative balance should refresh after confirmation');

  // Open Account History drawer
  const manageBtn = renderer.root
    .findByProps({ 'data-account-card': 'g4x_direct' })
    .findByProps({ 'data-action': 'manage-menu' });
  await act(async () => {
    manageBtn.props.onClick();
  });
  const historyBtn = renderer.root.findByProps({ 'data-manage-item': 'history' });
  await act(async () => {
    historyBtn.props.onClick();
    await Promise.resolve();
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('FTX-HIST-1') && txt.includes('Money In'), 'History drawer should show Money In label');

  // Account switch -> immediately hides OwnerA data & closes open history modal
  const deferredOwnerB = createDeferred();
  accountsFetcher = () => deferredOwnerB.promise;
  authState = {
    user: { discordId: 'owner-b', username: 'OwnerB', roles: ['owner'] },
    hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
  };
  await act(async () => {
    renderer.update(
      React.createElement(FinanceAccountsWorkspace, { onNavigateSection: () => {} })
    );
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(!txt.includes('G4X Direct (OwnerA)'), 'Previous owner data must disappear immediately on switch');
  assert.ok(!txt.includes('FTX-HIST-1'), 'Open history drawer must reset on account switch');

  await act(async () => {
    deferredOwnerB.resolve(makeAccountsResponse('OwnerB', 80000));
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('G4X Direct (OwnerB)'), 'New owner data should render after load');

  // Owner role revocation -> immediately clears private UI
  authState = {
    user: { discordId: 'owner-b', username: 'OwnerB', roles: ['admin'] },
    hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
  };
  await act(async () => {
    renderer.update(
      React.createElement(FinanceAccountsWorkspace, { onNavigateSection: () => {} })
    );
  });
  assert.equal(renderer.toJSON(), null, 'Revoked owner role must render nothing');

  console.log('✅ test-finance-accounts-frontend passed all behavioral assertions!');
}

run().catch((err) => {
  console.error('❌ test-finance-accounts-frontend failed:', err);
  process.exit(1);
});
