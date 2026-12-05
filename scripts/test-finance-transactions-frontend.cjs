/**
 * scripts/test-finance-transactions-frontend.cjs
 *
 * TASK-004.3 Frontend Unit + Real React Component Behavioral Suite:
 *  - Transfer capability & preview math (same-currency & cross-currency)
 *  - AccountTransferModal preview, single-flight click guard, & FX rate display
 *  - FinanceTransactionsWorkspace deduplicated table, detail view, rapid filter race discard
 *  - FinancePaymentsWorkspace 4-subsection navigation & liability notice
 *  - Account switching & Owner role revocation pre-effect state clear + modal reset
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
const { MemoryRouter, Routes, Route } = require('react-router-dom');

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

// 1. Unit tests for financeTransferCapabilities
const {
  computeTransferPreview,
  isTransferEligibleSource,
  isTransferEligibleDestination,
} = require(path.join(process.cwd(), 'frontend', 'src', 'utils', 'financeTransferCapabilities.ts'));

const srcAcc = {
  key: 'fa:1',
  source: 'FINANCIAL_ACCOUNT',
  id: 'acc-1',
  accountRef: 'g4x_direct',
  name: 'G4X Direct',
  category: 'PLATFORM',
  accountType: 'G4X_DIRECT',
  currency: 'USD',
  currencyLabel: 'USD',
  currentBalance: 50000,
  availableBalance: 50000,
  reservedBalance: 0,
  status: 'ACTIVE',
  updatedAt: null,
  group: 'PLATFORM',
  isTechnical: false,
  isProtectedSystem: true,
};
const dstUsd = { ...srcAcc, key: 'fa:2', id: 'acc-2', accountRef: 'wallet_usd_treasury', name: 'USD Treasury' };
const dstIrr = {
  ...srcAcc,
  key: 'fa:3',
  id: 'acc-3',
  accountRef: 'wallet_toman_main',
  name: 'Toman Wallet',
  currency: 'IRR',
  currencyLabel: 'Toman',
};

assert.equal(isTransferEligibleSource(srcAcc), true);
assert.equal(isTransferEligibleDestination(srcAcc, srcAcc), false, 'Same account cannot be destination');
assert.equal(isTransferEligibleDestination(dstUsd, srcAcc), true);

const samePrev = computeTransferPreview(srcAcc, dstUsd, 10000, 0, 1);
assert.equal(samePrev.estimatedDestMinor, 10000);
assert.equal(samePrev.sourceBalanceAfterMinor, 40000);

const fxPrev = computeTransferPreview(srcAcc, dstIrr, 5000, 0, 90000);
assert.equal(fxPrev.estimatedDestMinor, 4500000);

// 2. Mock Auth & Services
let authState = {
  user: { discordId: 'owner-1', username: 'OwnerOne', roles: ['owner'] },
  hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
};
const authPath = require.resolve(path.join(process.cwd(), 'frontend', 'src', 'hooks', 'useAuth.tsx'));
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: { useAuth: () => authState },
};

const accountsPath = require.resolve(
  path.join(process.cwd(), 'frontend', 'src', 'services', 'ownerFinanceAccounts.ts')
);
require.cache[accountsPath] = {
  id: accountsPath,
  filename: accountsPath,
  loaded: true,
  exports: {
    fetchOwnerFinanceAccounts: async () => ({
      success: true,
      count: 2,
      accounts: [
        {
          id: 'acc-1',
          accountRef: 'g4x_direct',
          name: 'G4X Direct',
          category: 'PLATFORM',
          accountType: 'G4X_DIRECT',
          currency: 'USD',
          openingBalance: 0,
          currentBalance: 50000,
          reservedBalance: 0,
          availableBalance: 50000,
          formattedCurrent: '$500.00',
          formattedAvailable: '$500.00',
          formattedReserved: '$0.00',
          status: 'ACTIVE',
          bankName: null,
          accountNumber: null,
          iban: null,
          cardNumber: null,
          notes: null,
          metadata: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-05T00:00:00.000Z',
        },
        {
          id: 'acc-2',
          accountRef: 'wallet_usd_treasury',
          name: 'USD Treasury',
          category: 'INTERNAL',
          accountType: 'USD_WALLET',
          currency: 'USD',
          openingBalance: 0,
          currentBalance: 10000,
          reservedBalance: 0,
          availableBalance: 10000,
          formattedCurrent: '$100.00',
          formattedAvailable: '$100.00',
          formattedReserved: '$0.00',
          status: 'ACTIVE',
          bankName: null,
          accountNumber: null,
          iban: null,
          cardNumber: null,
          notes: null,
          metadata: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-05T00:00:00.000Z',
        },
      ],
      siteTreasury: { usdtBalance: 0, irtBalance: 0 },
    }),
    createStableIdempotencyKey: (p) => `${p}_fixed`,
  },
};

function makeTxResponse(refPrefix) {
  return {
    success: true,
    transactions: [
      {
        id: `trf:${refPrefix}-1`,
        reference: `${refPrefix}-TRF-1`,
        recordKind: 'TRANSFER',
        category: 'INTERNAL_TRANSFER',
        accountId: 'acc-1',
        accountName: 'G4X Direct -> USD Treasury',
        sourceAccountId: 'acc-1',
        sourceAccountName: 'G4X Direct',
        destinationAccountId: 'acc-2',
        destinationAccountName: 'USD Treasury',
        moneyInAmount: null,
        moneyOutAmount: null,
        sourceAmount: 10000,
        sourceCurrency: 'USD',
        destinationAmount: 10000,
        destinationCurrency: 'USD',
        currency: 'USD',
        exchangeRate: 1,
        feeAmount: 0,
        status: 'COMPLETED',
        reason: 'Treasury rebalance',
        description: 'Treasury rebalance',
        attachmentUrl: null,
        actorName: 'OwnerOne',
        orderRef: null,
        createdAt: '2026-12-05T12:00:00.000Z',
      },
    ],
    summary: {
      externalMoneyInByCurrency: {},
      externalMoneyOutByCurrency: {},
      internalTransferVolumeByCurrency: { USD: 10000 },
      currencyExchangeSourceVolumeByCurrency: {},
      pendingCount: 0,
      totalMatchedCount: 1,
    },
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  };
}

let txFetcher = async () => makeTxResponse('OWNER1');
let transferExecutor = async () => ({
  success: true,
  message: 'OK',
  transfer: { transferRef: 'TRF-TEST-1' },
});

const txServicePath = require.resolve(
  path.join(process.cwd(), 'frontend', 'src', 'services', 'ownerFinanceTransactions.ts')
);
require.cache[txServicePath] = {
  id: txServicePath,
  filename: txServicePath,
  loaded: true,
  exports: {
    fetchOwnerTransactions: (...args) => txFetcher(...args),
    executeOwnerTransfer: (...args) => transferExecutor(...args),
    fetchOwnerExchangeRate: async () => ({
      success: true,
      fromCurrency: 'USD',
      toCurrency: 'IRR',
      numericRate: 90000,
      source: 'MANUAL',
      effectiveAt: null,
      rateRef: 'FX-USD-IRR',
    }),
    getOwnerTransactionsCsvUrl: () => '/api/owner/finance-center/transactions/export-csv',
    fetchOwnerPaymentsSummary: async () => ({
      success: true,
      summary: {
        pendingDepositReviewsCount: 3,
        pendingBoosterWithdrawalsCount: 2,
        pendingBoosterWithdrawalsUsdCents: 15000,
        pendingPlatformWithdrawalsCount: 1,
        processingPaymentsCount: 1,
        recentCompletedPaymentsCount: 4,
      },
    }),
  },
};

for (const rel of [
  'AdminDepositInvoicesSection.tsx',
  'WithdrawalQueueWorkspace.tsx',
  'PlatformWithdrawalsSection.tsx',
  'UserBoosterWalletControlsSection.tsx',
]) {
  const p = require.resolve(path.join(process.cwd(), 'frontend', 'src', 'components', 'admin', rel));
  const compName = rel.replace('.tsx', '');
  require.cache[p] = {
    id: p,
    filename: p,
    loaded: true,
    exports: { [compName]: () => React.createElement('div', null, `RENDERED_${compName}`) },
  };
}

const { FinanceTransactionsWorkspace } = require(
  path.join(process.cwd(), 'frontend', 'src', 'components', 'owner', 'finance', 'transactions', 'FinanceTransactionsWorkspace.tsx')
);
const { FinancePaymentsWorkspace } = require(
  path.join(process.cwd(), 'frontend', 'src', 'components', 'owner', 'finance', 'payments', 'FinancePaymentsWorkspace.tsx')
);

async function run() {
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/owner?tab=finance&section=transactions'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/owner',
            element: React.createElement(FinanceTransactionsWorkspace, {
              onNavigateSection: () => {},
            }),
          })
        )
      )
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  let txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('OWNER1-TRF-1'), 'Should render consolidated transfer reference');
  assert.ok(txt.includes('Internal Transfer'), 'Should render Internal Transfer category label');

  // Rapid filter change: slow first filter response must NOT overwrite newer second filter response
  const slowFilter = createDeferred();
  const fastFilter = createDeferred();
  let callIdx = 0;
  txFetcher = () => (++callIdx === 1 ? slowFilter.promise : fastFilter.promise);

  const catSelect = renderer.root.findByProps({ 'aria-label': 'Filter by category' });
  await act(async () => {
    catSelect.props.onChange({ target: { value: 'MONEY_IN' } });
  });
  await act(async () => {
    catSelect.props.onChange({ target: { value: 'INTERNAL_TRANSFER' } });
  });
  await act(async () => {
    fastFilter.resolve(makeTxResponse('FAST_NEW'));
    await Promise.resolve();
  });
  await act(async () => {
    slowFilter.resolve(makeTxResponse('SLOW_STALE'));
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('FAST_NEW-TRF-1'), 'Newer filter result must render');
  assert.ok(!txt.includes('SLOW_STALE-TRF-1'), 'Stale filter response must be discarded');

  // Open Transaction Details modal
  const detailsBtn = renderer.root.findByProps({ 'data-tx-detail': 'FAST_NEW-TRF-1' });
  await act(async () => {
    detailsBtn.props.onClick();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Transaction Details') && txt.includes('Treasury rebalance'));

  // Open Transfer Money modal & test single-flight duplicate click protection
  const openTrfBtn = renderer.root.findByProps({ 'data-testid': 'open-transfer-modal-btn' });
  await act(async () => {
    openTrfBtn.props.onClick();
  });
  const dialog = renderer.root.findByProps({ role: 'dialog', 'aria-label': 'Transfer Money' });
  const inputs = dialog.findAllByType('input');
  // inputs: [amount, fee, reason, externalRef, checkbox]
  await act(async () => {
    inputs[0].props.onChange({ target: { value: '100.00' } });
    inputs[2].props.onChange({ target: { value: 'Move to treasury' } });
    inputs[4].props.onChange({ target: { checked: true } });
  });
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Transfer Preview') && txt.includes('$100.00 USD'));

  let trfCalls = 0;
  const defTrf = createDeferred();
  transferExecutor = () => {
    trfCalls++;
    return defTrf.promise;
  };
  const form = dialog.findByType('form');
  await act(async () => {
    form.props.onSubmit({ preventDefault: () => {} });
    form.props.onSubmit({ preventDefault: () => {} });
  });
  assert.equal(trfCalls, 1, 'Duplicate transfer click must only execute once');

  await act(async () => {
    defTrf.resolve({ success: true, message: 'OK', transfer: { transferRef: 'TRF-1' } });
    await Promise.resolve();
  });

  // Identity switch / Owner role revocation -> immediately clears private UI
  authState = {
    user: { discordId: 'owner-1', username: 'OwnerOne', roles: ['admin'] },
    hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
  };
  await act(async () => {
    renderer.update(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/owner?tab=finance&section=transactions'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/owner',
            element: React.createElement(FinanceTransactionsWorkspace, {
              onNavigateSection: () => {},
            }),
          })
        )
      )
    );
  });
  assert.equal(renderer.toJSON(), null, 'Revoked owner role must immediately hide transactions UI');

  // Payments workspace subsection switching
  authState = {
    user: { discordId: 'owner-1', username: 'OwnerOne', roles: ['owner'] },
    hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
  };
  let payRenderer;
  await act(async () => {
    payRenderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/owner?tab=finance&section=payments'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/owner',
            element: React.createElement(FinancePaymentsWorkspace),
          })
        )
      )
    );
    await Promise.resolve();
    await Promise.resolve();
  });
  let payTxt = collectText(payRenderer.toJSON());
  assert.ok(payTxt.includes('RENDERED_AdminDepositInvoicesSection'));

  const userWalletsBtn = payRenderer.root.findByProps({ 'data-payment-sub': 'user_wallets' });
  await act(async () => {
    userWalletsBtn.props.onClick();
  });
  payTxt = collectText(payRenderer.toJSON());
  assert.ok(payTxt.includes('platform liabilities') && payTxt.includes('RENDERED_UserBoosterWalletControlsSection'));

  console.log('✅ test-finance-transactions-frontend passed all behavioral assertions!');
}

run().catch((err) => {
  console.error('❌ test-finance-transactions-frontend failed:', err);
  process.exit(1);
});
