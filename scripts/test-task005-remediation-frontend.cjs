/**
 * scripts/test-task005-remediation-frontend.cjs
 *
 * TASK-005.1 Behavioral & Functional Parity Regression Suite
 *
 * Tests actual React components (via react-test-renderer + MemoryRouter + controlled
 * service boundaries) to verify zero simulated financial flows, strict identity-scoped
 * pre-effect state & cancellation, complete dashboard/wallet feature parity, and
 * authoritative Rules CMS behavior.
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
const React = require('react');
const { act, create } = require('react-test-renderer');
const { MemoryRouter, Routes, Route } = require('react-router-dom');

global.window = {
  location: { origin: 'http://localhost:3000', href: 'http://localhost:3000/' },
  confirm: () => true,
  alert: () => {},
  open: () => {},
  print: () => {},
};
if (typeof global.navigator === 'undefined') {
  global.navigator = { clipboard: { writeText: async () => {} } };
}
if (typeof global.FileReader === 'undefined') {
  global.FileReader = class {
    readAsDataURL() {
      this.result = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==';
      if (typeof this.onload === 'function') {
        void this.onload();
      }
    }
  };
}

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
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map(collectText).join('').replace(/\s+/g, ' ');
  }
  if (node.type === 'style') return '';
  const inner = node.children ? node.children.map(collectText).join('') : '';
  const sep = typeof node.type === 'string' ? ` ${inner} ` : inner;
  return sep.replace(/\s+/g, ' ');
}

function findButtonByText(root, labelSubstring) {
  const buttons = root.findAll((n) => n.type === 'button');
  return buttons.find((b) => collectText(b).includes(labelSubstring));
}

async function flushMicrotasks() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });
}

// ─── Wire Controllable Auth + Services ───────────────────────────────────────
const authModule = require('../frontend/src/hooks/useAuth');
const withdrawService = require('../frontend/src/services/withdraw');
const walletService = require('../frontend/src/services/wallet');
const dashboardService = require('../frontend/src/services/dashboard');
const policyService = require('../frontend/src/services/policy');

let mockAuthState = {
  user: { discordId: 'user_A', username: 'UserA', displayName: 'User A', roles: ['booster', 'member'], advertiserRank: 'GOLD' },
  status: 'authenticated',
  hasRole: (...roles) => roles.some((r) => (mockAuthState.user?.roles || []).includes(r)),
  logout: async () => {},
  loginUrl: '/auth/discord',
};
authModule.useAuth = () => mockAuthState;

let handlers = {};
withdrawService.fetchWithdrawalOverview = (...args) => handlers.fetchWithdrawalOverview(...args);
withdrawService.requestWithdrawalQuote = (...args) => handlers.requestWithdrawalQuote(...args);
withdrawService.confirmWithdrawalRequest = (...args) => handlers.confirmWithdrawalRequest(...args);
withdrawService.fetchWithdrawalHistory = (...args) => handlers.fetchWithdrawalHistory(...args);
withdrawService.cancelWithdrawalRequest = (...args) => handlers.cancelWithdrawalRequest(...args);

walletService.fetchWalletOverview = (...args) => handlers.fetchWalletOverview(...args);
walletService.fetchDepositHistory = (...args) => handlers.fetchDepositHistory(...args);
walletService.fetchLedgerActivity = (...args) => handlers.fetchLedgerActivity(...args);
walletService.fetchIrtQuote = (...args) => handlers.fetchIrtQuote(...args);
walletService.uploadReceiptFile = (...args) => handlers.uploadReceiptFile(...args);
walletService.submitIrtDepositRequest = (...args) => handlers.submitIrtDepositRequest(...args);
walletService.createWalletCryptoDepositIntent = (...args) => handlers.createWalletCryptoDepositIntent(...args);
walletService.cancelWalletDepositIntent = (...args) => handlers.cancelWalletDepositIntent(...args);
walletService.submitWalletWithdrawal = (...args) => handlers.submitWalletWithdrawal(...args);

dashboardService.fetchDashboardOverview = (...args) => handlers.fetchDashboardOverview(...args);
dashboardService.fetchEarningsChart = (...args) => handlers.fetchEarningsChart(...args);
dashboardService.fetchWalletTransactions = (...args) => handlers.fetchWalletTransactions(...args);
dashboardService.fetchOrderHistory = (...args) => handlers.fetchOrderHistory(...args);

policyService.fetchPublicPolicy = (...args) => handlers.fetchPublicPolicy(...args);

const { QuickWithdrawModal } = require('../frontend/src/components/dashboard/QuickWithdrawModal');
const { DashboardPage } = require('../frontend/src/pages/DashboardPage');
const { TransactionHistorySection } = require('../frontend/src/components/wallet/redesign/TransactionHistorySection');
const { DepositWizard } = require('../frontend/src/components/wallet/redesign/DepositWizard');
const { WithdrawModal } = require('../frontend/src/components/wallet/WithdrawModal');
const { WithdrawalHistoryTable } = require('../frontend/src/components/withdraw/WithdrawalHistoryTable');
const { RulesPage } = require('../frontend/src/pages/RulesPage');
const { WalletPage } = require('../frontend/src/pages/WalletPage');

function makeWithdrawalOverview({ availableCents = 4000, cryptoAddress = null, bankIban = null } = {}) {
  return {
    success: true,
    wallet: {
      availableCents,
      availableUsd: `$${(availableCents / 100).toFixed(2)}`,
      reservedCents: 0,
      reservedUsd: '$0.00',
      pendingEarningsCents: 0,
      pendingEarningsUsd: '$0.00',
      confirmedEarningsCents: availableCents,
      confirmedEarningsUsd: `$${(availableCents / 100).toFixed(2)}`,
      totalPaidCents: 0,
      totalPaidUsd: '$0.00',
      pendingWithdrawalRequestsCents: 0,
      pendingWithdrawalRequestsUsd: '$0.00',
      eligibleWithdrawalCents: availableCents,
      eligibleWithdrawalUsd: `$${(availableCents / 100).toFixed(2)}`,
    },
    policy: {
      usdtBep20FeeCents: 30,
      usdtBep20FeeUsd: '$0.30',
      irtBankFeeCents: 100,
      irtBankFeeUsd: '$1.00',
      adminUsdIrtRate: 100000,
      irtRateDiscount: 0,
      effectiveIrtRate: 100000,
      irtTuesdayCutoffHour: 20,
      livePayoutsEnabled: true,
      scheduleSummary: 'Standard cycle',
    },
    payoutPreference: cryptoAddress || bankIban ? {
      bankAccountHolder: bankIban ? 'Alice' : null,
      bankIban,
      maskedBankIban: bankIban ? 'IR**9999' : null,
      cryptoAddress,
      maskedCryptoAddress: cryptoAddress ? '0x1234...9999' : null,
      cryptoNetwork: 'BEP20',
    } : null,
  };
}

function makeDashboardOverview({ discordId = 'user_A', availableUsd = '$777.00', activeStatus = 'CUSTOM_BACKEND_STAGE' } = {}) {
  return {
    success: true,
    profile: {
      discordId,
      username: discordId,
      displayName: `Display ${discordId}`,
      roles: ['booster', 'advertiser'],
      advertiserRank: 'GOLD',
      registrationStatus: 'APPROVED',
      approvedGames: [{ gameSlug: 'wow', gameName: 'World of Warcraft', approvalType: 'BOOSTER' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    wallet: {
      availableCents: 77700,
      availableUsd,
      pendingWithdrawalsCents: 0,
      pendingWithdrawalsUsd: '$0.00',
      totalEarningsCents: 150000,
      totalEarningsUsd: '$1,500.00',
      reservedCents: 2000,
      reservedUsd: '$20.00',
      pendingEarningsCents: 1500,
      pendingEarningsUsd: '$15.00',
      confirmedEarningsCents: 77700,
      confirmedEarningsUsd: availableUsd,
      paidCents: 50000,
      paidUsd: '$500.00',
      totalPaidCents: 50000,
      totalPaidUsd: '$500.00',
      refundedCents: 0,
      refundedUsd: '$0.00',
      totalHeldCents: 3500,
      totalHeldUsd: '$35.00',
      lifetimeEarnedCents: 150000,
      lifetimeEarnedUsd: '$1,500.00',
      eligibleWithdrawalCents: 77700,
      eligibleWithdrawalUsd: availableUsd,
    },
    activeOrders: [
      {
        id: 101,
        orderRef: 'ORD-101',
        gameSlug: 'custom-rpg',
        gameDisplayName: 'Custom RPG',
        serviceDisplayName: 'Dungeon Carry',
        orderMode: 'pilot',
        status: activeStatus,
        userRelation: 'booster',
        assignmentRole: 'DPS',
        assignmentStatus: 'ACTIVE',
        payoutCents: 12000,
        payoutUsd: '$120.00',
        channelUrl: 'https://discord.com/channels/1/2',
        runsCount: 0,
        completedRunsCount: 0,
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    earningsChart: {
      range: '30d',
      periodLabel: 'Last 30 Days',
      currentPeriodTotalCents: 45000,
      currentPeriodTotalUsd: '$450.00',
      previousPeriodTotalCents: 30000,
      previousPeriodTotalUsd: '$300.00',
      growthPercentage: '+37%',
      growthDirection: 'up',
      points: [{ date: '2026-03-01', label: 'Mar 1', amountCents: 45000, amountUsd: '$450.00', orderCount: 3 }],
    },
    orderEarningsBreakdown: [
      {
        orderId: 101,
        orderRef: 'ORD-101',
        gameSlug: 'wow',
        gameDisplayName: 'World of Warcraft',
        serviceDisplayName: 'Raid Heroic',
        assignmentRole: 'DPS',
        orderStatus: 'COMPLETED',
        amountCents: 12000,
        amountUsd: '$120.00',
        earningsStage: 'released',
        stageLabel: 'Released',
        date: '2026-03-01',
      },
    ],
    counts: { activeOrdersCount: 1, completedOrdersCount: 12, totalTransactionsCount: 25 },
  };
}

async function runTests() {
  console.log('\n🧪 Running TASK-005.1 Frontend Functional Parity & Safety Tests...\n');

  // ── 1. QuickWithdrawModal P0 Remediation ────────────────────────────────────
  console.log('1. QuickWithdrawModal: authoritative balances, presets, quote+confirm, rejection & double-click lock...');
  let quoteCalls = 0;
  let confirmCalls = 0;
  let onSuccessCalls = [];
  let quoteDeferred = null;
  let confirmDeferred = null;

  mockAuthState = {
    user: { discordId: 'user_A', username: 'UserA', displayName: 'User A', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
  };

  handlers.fetchWithdrawalOverview = async () => makeWithdrawalOverview({ availableCents: 4000, cryptoAddress: null });
  handlers.fetchWalletOverview = async () => ({ success: true, wallet: { availableCents: 4000, availableUsd: '$40.00', isFrozen: false, frozenUsd: '0.00' } });
  handlers.requestWithdrawalQuote = async (payload) => {
    quoteCalls++;
    return {
      success: true,
      quote: {
        id: 501,
        withdrawalRef: 'WTH-501',
        payoutMethod: payload.payoutMethod,
        requestedUsdCents: payload.requestedUsdCents,
        requestedUsd: (payload.requestedUsdCents / 100).toFixed(2),
        fixedFeeUsdCents: 30,
        fixedFeeUsd: '0.30',
        netUsdCents: payload.requestedUsdCents - 30,
        netUsd: ((payload.requestedUsdCents - 30) / 100).toFixed(2),
        quoteRate: null,
        effectiveRate: null,
        rateDiscount: null,
        quotedNetPayoutAmount: ((payload.requestedUsdCents - 30) / 100).toFixed(2),
        quotedCurrency: 'USDT',
        destinationAddress: payload.destinationAddress,
        maskedDestinationAddress: '0x1111...1111',
        status: 'QUOTED',
        simplifiedStatus: { label: 'Quoted', colorClass: 'warn', rawStatus: 'QUOTED' },
      },
    };
  };
  handlers.confirmWithdrawalRequest = async () => {
    confirmCalls++;
    return confirmDeferred.promise;
  };

  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(QuickWithdrawModal, {
          onClose: () => {},
          onSuccess: (msg) => onSuccessCalls.push(msg),
        })
      )
    );
  });
  await flushMicrotasks();

  const modalText1 = collectText(renderer.toJSON());
  assert(!modalText1.includes('TQn9Y2khEsLJW1ChVWFMSMeSTow5KaxnSE'), 'Must NOT prefill hardcoded fake TRC20 address');
  assert(!modalText1.includes('1,250.00') && !modalText1.includes('250.00'), 'Must NOT prefill hardcoded fake balance or amount');
  assert(modalText1.includes('$40.00'), 'Must render authoritative $40.00 available balance');

  // Verify empty destination when no preference exists
  const inputs = renderer.root.findAll((n) => n.type === 'input');
  const amountInput = inputs.find((i) => i.props.type === 'number');
  const destInput = inputs.find((i) => i.props.type === 'text');
  assert.equal(destInput.props.value, '', 'Destination must be empty when user has no payout preference');

  // Click 25% preset -> should calculate $10.00 from $40.00
  const btn25 = findButtonByText(renderer.root, '25%');
  await act(async () => {
    btn25.props.onClick();
  });
  assert.equal(renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.value, '10.00');

  // Invalid insufficient balance must reject without calling API
  await act(async () => {
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.onChange({ target: { value: '99.00' } });
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'text').props.onChange({ target: { value: '0x1234567890abcdef1234567890abcdef12345678' } });
  });
  await act(async () => {
    const form = renderer.root.find((n) => n.type === 'form');
    await form.props.onSubmit({ preventDefault: () => {} });
  });
  assert.equal(quoteCalls, 0, 'Insufficient balance must NOT call quote endpoint');
  assert(collectText(renderer.toJSON()).includes('exceeds available balance'));

  // Valid $10.00 BEP-20 request -> Get Official Quote
  await act(async () => {
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.onChange({ target: { value: '10.00' } });
  });
  await act(async () => {
    await renderer.root.find((n) => n.type === 'form').props.onSubmit({ preventDefault: () => {} });
  });
  assert.equal(quoteCalls, 1);
  assert(collectText(renderer.toJSON()).includes('Authoritative Quote Ready'));

  // Double-click Confirm Withdrawal while in-flight -> only 1 confirm call, NO success before resolve
  confirmDeferred = createDeferred();
  const confirmBtn = findButtonByText(renderer.root, 'Confirm Withdrawal');
  await act(async () => {
    const p1 = confirmBtn.props.onClick();
    const p2 = confirmBtn.props.onClick();
    assert.equal(confirmCalls, 1, 'Double click must only send 1 confirm request');
    assert.equal(onSuccessCalls.length, 0, 'Must NOT call onSuccess before server confirmation');
    confirmDeferred.reject(new Error('Server refused withdrawal'));
    await Promise.allSettled([p1, p2]);
  });
  assert.equal(onSuccessCalls.length, 0, 'Server rejection must NEVER call onSuccess');
  assert(collectText(renderer.toJSON()).includes('Server refused withdrawal'));

  // Successful server confirmation
  confirmDeferred = createDeferred();
  await act(async () => {
    const p = findButtonByText(renderer.root, 'Confirm Withdrawal').props.onClick();
    confirmDeferred.resolve({
      success: true,
      request: {
        id: 501,
        withdrawalRef: 'WTH-501',
        payoutMethod: 'USDT_BEP20',
        requestedUsdCents: 1000,
        requestedUsd: '10.00',
        fixedFeeUsdCents: 30,
        fixedFeeUsd: '0.30',
        netUsdCents: 970,
        netUsd: '9.70',
        quotedNetPayoutAmount: '9.70',
        quotedCurrency: 'USDT',
        status: 'PENDING',
        simplifiedStatus: { label: 'Pending', colorClass: 'warn', rawStatus: 'PENDING' },
      },
      wallet: {},
    });
    await p;
  });
  assert.equal(onSuccessCalls.length, 1);
  assert(collectText(renderer.toJSON()).includes('Withdrawal Confirmed (#WTH-501)'));
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ QuickWithdrawModal passed all P0 checks');

  // ── 2. DashboardPage Parity, Account Switch, Logout & Delayed Responses ────
  console.log('2. DashboardPage: parity sections, unknown status, pre-effect switch, logout & delayed chart...');
  let ovDeferredB = createDeferred();
  let chart7dDeferred = createDeferred();
  let chart90dDeferred = createDeferred();
  let historyCalls = [];

  mockAuthState = {
    user: { discordId: 'user_A', username: 'UserA', displayName: 'User A', roles: ['booster'], advertiserRank: 'GOLD' },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
  };

  handlers.fetchDashboardOverview = async () => makeDashboardOverview({ discordId: 'user_A', availableUsd: '$777.00', activeStatus: 'CUSTOM_BACKEND_STAGE' });
  handlers.fetchWalletTransactions = async () => ({
    success: true,
    transactions: [
      { id: 1, entryRef: 'TX-1', entryType: 'BOOSTER_ESCROW_RELEASE', direction: 'CREDIT', amountCents: 5000, amountUsd: '$50.00', balanceAfterAvailableCents: 77700, balanceAfterAvailableUsd: '$777.00', balanceAfterReservedCents: 0, balanceAfterReservedUsd: '$0.00', description: 'Order payout', orderRef: 'ORD-101', createdAt: '2026-03-01T00:00:00.000Z' },
    ],
    pagination: { page: 1, limit: 6, total: 1, totalPages: 1 },
  });
  handlers.fetchOrderHistory = async (params) => {
    historyCalls.push(params);
    return {
      success: true,
      orders: [
        { id: 201, orderRef: 'HIST-201', gameSlug: 'wow', gameDisplayName: 'World of Warcraft', serviceDisplayName: 'M+ 15', orderMode: 'pilot', status: 'completed', userRelation: 'booster', amountCents: 4000, amountUsd: '40.00', currency: 'USD', completedAt: '2026-03-02T00:00:00.000Z', createdAt: '2026-03-01T00:00:00.000Z' },
      ],
      pagination: { page: params.page || 1, limit: 8, total: 1, totalPages: 1 },
    };
  };
  handlers.fetchEarningsChart = async (range) => {
    if (range === '7d') return chart7dDeferred.promise;
    if (range === '90d') return chart90dDeferred.promise;
    return makeDashboardOverview().earningsChart;
  };

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(DashboardPage)
      )
    );
  });
  await flushMicrotasks();

  const dashTextA = collectText(renderer.toJSON());
  assert(dashTextA.includes('$777.00'), 'Must render Account A balance');
  assert(dashTextA.includes('CUSTOM BACKEND STAGE'), 'Must preserve unknown status instead of Assigned');
  assert(dashTextA.includes('Complete Order History') && dashTextA.includes('HIST-201'), 'Must restore OrderHistorySection');
  assert(dashTextA.includes('Order Earnings Breakdown') && dashTextA.includes('ORD-101'), 'Must restore OrderEarningsBreakdown');
  assert(dashTextA.includes('7D'), 'Must expose 7D chart range button');

  // Verify OrderDetailsModal omits artificial 50% when runsCount === 0
  await act(async () => {
    findButtonByText(renderer.root, 'View Details').props.onClick();
  });
  const modalDetailsText = collectText(renderer.toJSON());
  const fiftyIdx = modalDetailsText.indexOf('50%');
  assert(
    fiftyIdx === -1,
    `Must NOT fabricate 50% execution progress (found: "${modalDetailsText.slice(Math.max(0, fiftyIdx - 30), fiftyIdx + 30)}")`
  );
  assert(modalDetailsText.includes('Not tracked by run count'));

  // Out-of-order delayed chart ranges: request 7D (slow) then 90D (fast)
  await act(async () => {
    findButtonByText(renderer.root, '7D').props.onClick();
    findButtonByText(renderer.root, '90D').props.onClick();
  });
  await act(async () => {
    chart90dDeferred.resolve({
      range: '90d', periodLabel: 'Last 90 Days', currentPeriodTotalCents: 99900, currentPeriodTotalUsd: '$999.00',
      previousPeriodTotalCents: 0, previousPeriodTotalUsd: '$0.00', growthPercentage: '+100%', growthDirection: 'up', points: [],
    });
  });
  assert(collectText(renderer.toJSON()).includes('$999.00'), 'Fast 90d response must render');
  await act(async () => {
    chart7dDeferred.resolve({
      range: '7d', periodLabel: 'Last 7 Days', currentPeriodTotalCents: 11100, currentPeriodTotalUsd: '$111.00',
      previousPeriodTotalCents: 0, previousPeriodTotalUsd: '$0.00', growthPercentage: '+10%', growthDirection: 'up', points: [],
    });
  });
  assert(!collectText(renderer.toJSON()).includes('$111.00'), 'Delayed 7d response must NOT overwrite 90d chart');

  // Switch Account A -> Account B while overview pending; also verify modal resets synchronously
  mockAuthState = {
    user: { discordId: 'user_B', username: 'UserB', displayName: 'User B', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
  };
  handlers.fetchDashboardOverview = async () => ovDeferredB.promise;
  await act(async () => {
    renderer.update(
      React.createElement(MemoryRouter, null, React.createElement(DashboardPage))
    );
  });
  // Synchronous pre-effect check (BEFORE ovDeferredB resolves!)
  const preEffectDashText = collectText(renderer.toJSON());
  assert(!preEffectDashText.includes('$777.00'), 'Account A balance must NOT leak during pre-effect render of Account B');

  await act(async () => {
    ovDeferredB.resolve(makeDashboardOverview({ discordId: 'user_B', availableUsd: '$88.00' }));
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('$88.00'));
  assert(!collectText(renderer.toJSON()).includes('Order Details'), 'Private modal must reset on account switch');

  // Logout during pending request
  const logoutOvDeferred = createDeferred();
  mockAuthState = {
    user: { discordId: 'user_C', username: 'UserC', displayName: 'User C', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
  };
  handlers.fetchDashboardOverview = async () => logoutOvDeferred.promise;
  await act(async () => {
    renderer.update(React.createElement(MemoryRouter, null, React.createElement(DashboardPage)));
  });
  mockAuthState = { user: null, status: 'unauthenticated', hasRole: () => false, logout: async () => {} };
  await act(async () => {
    renderer.update(React.createElement(MemoryRouter, null, React.createElement(DashboardPage)));
  });
  await act(async () => {
    logoutOvDeferred.resolve(makeDashboardOverview({ discordId: 'user_C', availableUsd: '$555.00' }));
  });
  assert(!collectText(renderer.toJSON()).includes('$555.00'), 'Logged-out session must ignore delayed overview resolution');
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ DashboardPage passed all P1/P2 checks');

  // ── 3. TransactionHistorySection: >30 records Pagination, Error, Stale Switch, Booster ──
  console.log('3. TransactionHistorySection: >30 records server pagination, stale response discard, error state & Booster lock...');
  let slowDepositDeferred = createDeferred();
  handlers.fetchDepositHistory = async (page, limit) => {
    if (page === 1 && limit === 10) {
      return {
        success: true,
        deposits: Array.from({ length: 10 }, (_, idx) => ({
          id: idx + 1,
          fundingRef: `DEP-${idx + 1}`,
          date: '2026-03-01T10:00:00.000Z',
          fundingMethod: 'MANUAL_CARD',
          expectedUsdCents: 1000,
          expectedUsd: '$10.00',
          status: 'COMPLETED',
        })),
        total: 35,
        page: 1,
        limit: 10,
        totalPages: 4,
      };
    }
    if (page === 2 && limit === 10) {
      return {
        success: true,
        deposits: Array.from({ length: 10 }, (_, idx) => ({
          id: idx + 11,
          fundingRef: `DEP-${idx + 11}`,
          date: '2026-03-01T10:00:00.000Z',
          fundingMethod: 'MANUAL_CARD',
          expectedUsdCents: 2000,
          expectedUsd: '$20.00',
          status: 'PENDING',
        })),
        total: 35,
        page: 2,
        limit: 10,
        totalPages: 4,
      };
    }
    return slowDepositDeferred.promise;
  };
  handlers.fetchLedgerActivity = async (page, limit) => ({
    success: true,
    entries: [{ id: 901, entryRef: 'LED-901', entryType: 'DEPOSIT', direction: 'CREDIT', amountCents: 1000, amountUsd: '$10.00', balanceAfterAvailableCents: 1000, balanceAfterAvailableUsd: '$10.00', createdAt: '2026-03-01T00:00:00.000Z' }],
    total: 1,
    page,
    limit,
    totalPages: 1,
  });
  handlers.fetchWithdrawalHistory = async () => ({
    success: true,
    withdrawals: [],
    pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  });

  await act(async () => {
    renderer = create(
      React.createElement(TransactionHistorySection, {
        refreshTrigger: 0,
        userId: 'user_A',
        canDeposit: true,
      })
    );
  });
  await flushMicrotasks();

  assert(collectText(renderer.toJSON()).includes('Page 1 of 4 (35 records)'));
  assert(collectText(renderer.toJSON()).includes('DEP-1'));

  await act(async () => {
    findButtonByText(renderer.root, 'Next').props.onClick();
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('Page 2 of 4 (35 records)'));
  assert(collectText(renderer.toJSON()).includes('DEP-11'));

  // API error must render alert + Retry (not empty state)
  handlers.fetchDepositHistory = async () => { throw new Error('Ledger service down'); };
  await act(async () => {
    findButtonByText(renderer.root, 'Previous').props.onClick();
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('Ledger service down'), 'API failure must display error banner');
  assert(findButtonByText(renderer.root, 'Retry'), 'API failure must show Retry button');

  // Switch to Booster (canDeposit = false) -> Deposit Requests tab hidden, defaults to Withdrawals
  await act(async () => {
    renderer.update(
      React.createElement(TransactionHistorySection, {
        refreshTrigger: 0,
        userId: 'user_booster',
        canDeposit: false,
      })
    );
  });
  await flushMicrotasks();
  assert(!findButtonByText(renderer.root, 'Deposit Requests'), 'Booster must NOT see Deposit Requests tab');
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ TransactionHistorySection passed all P1 checks');

  // ── 4. DepositWizard & CardToCardDepositForm: Missing Quote / Receipt Fail-Closed ──
  console.log('4. DepositWizard: fail-closed when bank unconfigured, quote fails/expired, receipt fails...');
  let depositSubmitCalls = 0;
  handlers.fetchIrtQuote = async () => { throw new Error('Quote server down'); };
  handlers.uploadReceiptFile = async () => ({ success: false, error: 'Upload virus scan rejected' });
  handlers.submitIrtDepositRequest = async () => {
    depositSubmitCalls++;
    return { success: true, fundingRequest: { fundingRef: 'FUND-999' } };
  };

  await act(async () => {
    renderer = create(
      React.createElement(DepositWizard, {
        userId: 'user_A',
        bankDetails: { bankName: 'Not configured', cardNumber: '', accountHolder: '', isConfigured: false },
        ratesAndPolicies: { adminUsdIrtRate: null, incomingIrtFeeRate: null, isCryptoActive: false, cryptoLiveCollectionEnabled: false, liveCreditsEnabled: false, quoteTtlMinutes: 15 },
        onDepositSuccess: () => {},
      })
    );
  });
  // Step 1 -> Step 2
  await act(async () => {
    findButtonByText(renderer.root, 'Continue').props.onClick();
  });
  await flushMicrotasks();

  const cardText1 = collectText(renderer.toJSON());
  assert(!cardText1.includes('5022-2910-8834-1122'), 'Must NOT display hardcoded card number');
  assert(!cardText1.includes('112,000') && !cardText1.includes('112000'), 'Must NOT display fallback rate 112000');
  assert(cardText1.includes('not currently configured'), 'Must display unconfigured bank warning');

  await act(async () => {
    findButtonByText(renderer.root, 'Continue to Review').props.onClick();
  });
  assert(collectText(renderer.toJSON()).includes('Quote server down') || collectText(renderer.toJSON()).includes('authoritative IRT quote'), 'Must block advancement when quote unavailable');
  assert.equal(depositSubmitCalls, 0);

  // Now supply configured bank + valid quote, verify receipt upload failure blocks Continue
  handlers.fetchIrtQuote = async () => ({
    success: true,
    quote: {
      targetUsdCents: 5000,
      adminUsdIrtRate: 95000,
      incomingIrtFeeRate: 0.01,
      baseIrtAmount: 4750000,
      feeIrtAmount: 47500,
      totalIrtAmount: 4797500,
      quoteExpiresAt: new Date(Date.now() + 10 * 60000).toISOString(),
      quoteHash: 'auth-hash-valid',
    },
  });

  await act(async () => {
    renderer.update(
      React.createElement(DepositWizard, {
        userId: 'user_B',
        bankDetails: { bankName: 'Melli', cardNumber: '6037-9911-0000-1111', accountHolder: 'G4X Official', isConfigured: true },
        ratesAndPolicies: { adminUsdIrtRate: 95000, incomingIrtFeeRate: 0.01, isCryptoActive: true, cryptoLiveCollectionEnabled: true, liveCreditsEnabled: true, quoteTtlMinutes: 15 },
        onDepositSuccess: () => {},
      })
    );
  });
  await act(async () => {
    findButtonByText(renderer.root, 'Continue').props.onClick();
  });
  await flushMicrotasks();

  // Wait for 300ms quote debounce
  await act(async () => { await new Promise((r) => setTimeout(r, 360)); });
  assert(collectText(renderer.toJSON()).includes('4,797,500'), 'Must display authoritative server quote');

  // Upload fails -> must NOT fabricate local-receipt-*
  const fileInput = renderer.root.find((n) => n.type === 'input' && n.props.type === 'file');
  await act(async () => {
    await fileInput.props.onChange({ target: { files: [{ name: 'test.png', size: 1024 }] } });
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('Upload virus scan rejected') || collectText(renderer.toJSON()).includes('Upload incomplete'));
  await act(async () => {
    findButtonByText(renderer.root, 'Continue to Review').props.onClick();
  });
  assert.equal(collectText(renderer.toJSON()).includes('Review & Confirm Deposit Request'), false, 'Failed receipt upload must block Step 3');
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ DepositWizard & CardToCardDepositForm passed all fail-closed checks');

  // ── 5. RulesPage Authoritative Protection ───────────────────────────────────
  console.log('5. RulesPage: blocks silent fallback to bundled DEFAULT_PUBLIC_POLICY on error, supports Retry...');
  handlers.fetchPublicPolicy = async () => { throw new Error('Rules API offline'); };

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(RulesPage)
      )
    );
  });
  await flushMicrotasks();

  const rulesErrText = collectText(renderer.toJSON());
  assert(rulesErrText.includes('Rules API offline'), 'Must render explicit API error');
  assert(!rulesErrText.includes('General Platform Rules & Governance'), 'Must NEVER silently render DEFAULT_PUBLIC_POLICY when backend fails');
  const retryBtn = findButtonByText(renderer.root, 'Try Again') || findButtonByText(renderer.root, 'Retry');
  assert(retryBtn, 'Must provide a Retry button');

  handlers.fetchPublicPolicy = async () => ({
    success: true,
    policy: {
      id: 9,
      versionNumber: 42,
      title: 'Authoritative Rules v42',
      status: 'PUBLISHED',
      effectiveDate: '2026-04-01T00:00:00.000Z',
      changelog: 'v42 update',
      sections: [
        {
          id: 1,
          sectionKey: 'gov',
          sectionNumber: 1,
          title: 'Live CMS Section Alpha',
          content: 'Backend verified clause.',
          isActive: true,
          sortOrder: 1,
          subsections: [],
        },
      ],
    },
  });

  await act(async () => {
    retryBtn.props.onClick();
  });
  await flushMicrotasks();
  const rulesOkText = collectText(renderer.toJSON());
  assert(rulesOkText.includes('Authoritative Rules v42') && rulesOkText.includes('Version 42.0 Published'), 'Must render authoritative backend version after retry');
  assert(rulesOkText.includes('Live CMS Section Alpha'), 'Must render backend CMS sections');
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ RulesPage passed authoritative CMS check');

  // ── 6. WalletPage Identity Isolation & Valid DepositWizard IRT / Crypto Submissions ──
  console.log('6. WalletPage: pre-effect user isolation, modal reset & valid IRT / Crypto deposit flows...');
  let lateWalletADeferred = createDeferred();
  let walletBDeferred = createDeferred();

  mockAuthState = {
    user: { discordId: 'wallet_A', username: 'WalletA', displayName: 'Wallet A', roles: ['advertiser'] },
    status: 'authenticated',
    hasRole: (r) => r === 'advertiser',
    logout: async () => {},
  };

  handlers.fetchWalletOverview = async () => ({
    success: true,
    user: { discordId: 'wallet_A', username: 'WalletA', canDeposit: true },
    wallet: {
      availableCents: 32100,
      availableUsd: '$321.00',
      reservedCents: 0,
      reservedUsd: '$0.00',
      pendingEarningsCents: 0,
      pendingEarningsUsd: '$0.00',
      confirmedEarningsCents: 32100,
      confirmedEarningsUsd: '$321.00',
      totalPaidCents: 0,
      totalPaidUsd: '$0.00',
      totalRefundedCents: 0,
      totalRefundedUsd: '$0.00',
      totalHeldCents: 0,
      totalHeldUsd: '$0.00',
      lifetimeEarnedCents: 32100,
      lifetimeEarnedUsd: '$321.00',
      updatedAt: '2026-03-01T12:00:00.000Z',
    },
    ratesAndPolicies: { adminUsdIrtRate: 98000, incomingIrtFeeRate: 0.01, isCryptoActive: true, cryptoLiveCollectionEnabled: true, liveCreditsEnabled: true, quoteTtlMinutes: 15 },
    bankDetails: { bankName: 'Saman', cardNumber: '6219-8610-0000-2222', accountHolder: 'G4X Official', isConfigured: true },
  });
  handlers.fetchDepositHistory = async () => ({ success: true, deposits: [], total: 0, page: 1, limit: 10, totalPages: 1 });
  handlers.fetchLedgerActivity = async () => ({ success: true, entries: [], total: 0, page: 1, limit: 10, totalPages: 1 });
  handlers.fetchWithdrawalHistory = async () => ({ success: true, withdrawals: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } });

  await act(async () => {
    renderer = create(React.createElement(MemoryRouter, null, React.createElement(WalletPage)));
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('$321.00'), 'Wallet A balance must render');

  // Switch Wallet A -> Wallet B synchronously while response pending
  mockAuthState = {
    user: { discordId: 'wallet_B', username: 'WalletB', displayName: 'Wallet B', roles: ['advertiser'] },
    status: 'authenticated',
    hasRole: (r) => r === 'advertiser',
    logout: async () => {},
  };
  handlers.fetchWalletOverview = async () => walletBDeferred.promise;
  await act(async () => {
    renderer.update(React.createElement(MemoryRouter, null, React.createElement(WalletPage)));
  });
  assert(!collectText(renderer.toJSON()).includes('$321.00'), 'Wallet A balance must NOT flash pre-effect for Wallet B');

  await act(async () => {
    walletBDeferred.resolve({
      success: true,
      user: { discordId: 'wallet_B', username: 'WalletB', canDeposit: true },
      wallet: {
        availableCents: 6400,
        availableUsd: '$64.00',
        reservedCents: 0,
        reservedUsd: '$0.00',
        pendingEarningsCents: 0,
        pendingEarningsUsd: '$0.00',
        confirmedEarningsCents: 6400,
        confirmedEarningsUsd: '$64.00',
        totalPaidCents: 0,
        totalPaidUsd: '$0.00',
        totalRefundedCents: 0,
        totalRefundedUsd: '$0.00',
        totalHeldCents: 0,
        totalHeldUsd: '$0.00',
        lifetimeEarnedCents: 6400,
        lifetimeEarnedUsd: '$64.00',
        updatedAt: '2026-03-01T12:00:00.000Z',
      },
      ratesAndPolicies: { adminUsdIrtRate: 98000, incomingIrtFeeRate: 0.01, isCryptoActive: true, cryptoLiveCollectionEnabled: true, liveCreditsEnabled: true, quoteTtlMinutes: 15 },
      bankDetails: { bankName: 'Saman', cardNumber: '6219-8610-0000-2222', accountHolder: 'G4X Official', isConfigured: true },
    });
  });
  await flushMicrotasks();
  assert(collectText(renderer.toJSON()).includes('$64.00'), 'Wallet B authoritative balance must render');
  await act(async () => { renderer.unmount(); });

  // End-to-end happy Card-to-Card & NOWPayments Crypto deposit wizard checks
  let submittedIrtPayload = null;
  let submittedCryptoArgs = null;
  handlers.uploadReceiptFile = async () => ({ success: true, fileKey: 'receipts/verified-01.png' });
  handlers.submitIrtDepositRequest = async (payload) => {
    submittedIrtPayload = payload;
    return { success: true, fundingRequest: { fundingRef: 'FUND-AUTH-77' } };
  };
  handlers.createWalletCryptoDepositIntent = async (amt, cur) => {
    submittedCryptoArgs = { amt, cur };
    return {
      success: true,
      invoiceUrl: 'https://nowpayments.io/payment/?iid=555',
      deposit: { id: 88, intentRef: 'INT-88', amountUsd: amt, payCurrency: cur, invoiceUrl: 'https://nowpayments.io/payment/?iid=555', status: 'WAITING' },
    };
  };

  await act(async () => {
    renderer = create(
      React.createElement(DepositWizard, {
        userId: 'wallet_B',
        bankDetails: { bankName: 'Saman', cardNumber: '6219-8610-0000-2222', accountHolder: 'G4X Official', isConfigured: true },
        ratesAndPolicies: { adminUsdIrtRate: 95000, incomingIrtFeeRate: 0.01, isCryptoActive: true, cryptoLiveCollectionEnabled: true, liveCreditsEnabled: true, quoteTtlMinutes: 15 },
        onDepositSuccess: () => {},
      })
    );
  });
  await act(async () => { findButtonByText(renderer.root, 'Continue').props.onClick(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 360)); });

  // Fill last4 + tracking ref + upload receipt
  const allTextInputs = renderer.root.findAll((n) => n.type === 'input' && n.props.type === 'text');
  await act(async () => {
    allTextInputs[0].props.onChange({ target: { value: '4321' } });
    allTextInputs[1].props.onChange({ target: { value: '99887766' } });
    await renderer.root.find((n) => n.type === 'input' && n.props.type === 'file').props.onChange({ target: { files: [{ name: 'ok.png', size: 1024 }] } });
  });
  await flushMicrotasks();
  await act(async () => { findButtonByText(renderer.root, 'Continue to Review').props.onClick(); });
  assert(collectText(renderer.toJSON()).includes('Uploaded & Verified'));

  await act(async () => {
    await findButtonByText(renderer.root, 'Confirm & Submit Deposit').props.onClick();
  });
  assert.equal(submittedIrtPayload.quoteHash, 'auth-hash-valid');
  assert(collectText(renderer.toJSON()).includes('FUND-AUTH-77'), 'Must render backend fundingRef instead of fake DEP-802');

  // Switch to Crypto via Reset -> Select Crypto -> Continue -> Confirm
  await act(async () => { findButtonByText(renderer.root, 'Make Another Deposit').props.onClick(); });
  const cryptoCard = renderer.root
    .findAll((n) => typeof n.type === 'string' && typeof n.props?.onClick === 'function')
    .find((b) => collectText(b).includes('Crypto (NOWPayments)'));
  assert(cryptoCard, 'Crypto (NOWPayments) selector must render');
  await act(async () => { cryptoCard.props.onClick(); });
  await act(async () => { findButtonByText(renderer.root, 'Continue').props.onClick(); });
  await act(async () => { findButtonByText(renderer.root, 'Continue to Review').props.onClick(); });
  await act(async () => { await findButtonByText(renderer.root, 'Generate NOWPayments Invoice').props.onClick(); });
  assert.equal(submittedCryptoArgs.amt, 50);
  const cryptoOut = collectText(renderer.toJSON());
  assert(cryptoOut.includes('Waiting for Payment (NOWPayments)') && cryptoOut.includes('#INT-88'));
  void lateWalletADeferred;
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ WalletPage & end-to-end DepositWizard flows passed');

  // ── 7. TASK-005.2: QuickWithdrawModal Fail-Closed Wallet Check & Quote Safety ──
  console.log('7. QuickWithdrawModal: fail-closed when wallet check fails, Retry recovery, eligible balance limit, quote safety...');
  mockAuthState = {
    user: { discordId: 'qw_user_A', username: 'QwA', displayName: 'QW User A', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  let qwFailWallet = true;
  let qwQuoteCalls = 0;
  handlers.fetchWithdrawalOverview = async () => ({
    ...makeWithdrawalOverview({ availableCents: 6000, cryptoAddress: '0x1111111111111111111111111111111111111111' }),
    wallet: {
      ...makeWithdrawalOverview({ availableCents: 6000 }).wallet,
      availableCents: 6000,
      availableUsd: '60.00',
      eligibleWithdrawalCents: 3000,
      eligibleWithdrawalUsd: '30.00',
    },
  });
  handlers.fetchWalletOverview = async () => {
    if (qwFailWallet) {
      throw new Error('Wallet service unavailable');
    }
    return { success: true, wallet: { availableCents: 6000, availableUsd: '$60.00', isFrozen: false, frozenUsd: '0.00' } };
  };
  handlers.requestWithdrawalQuote = async (payload) => {
    qwQuoteCalls++;
    return {
      success: true,
      quote: {
        id: 801,
        withdrawalRef: 'WTH-801',
        payoutMethod: payload.payoutMethod,
        requestedUsdCents: payload.requestedUsdCents,
        requestedUsd: (payload.requestedUsdCents / 100).toFixed(2),
        fixedFeeUsdCents: 30,
        fixedFeeUsd: '0.30',
        netUsdCents: payload.requestedUsdCents - 30,
        netUsd: ((payload.requestedUsdCents - 30) / 100).toFixed(2),
        quoteRate: null,
        effectiveRate: null,
        rateDiscount: null,
        quotedNetPayoutAmount: ((payload.requestedUsdCents - 30) / 100).toFixed(2),
        quotedCurrency: 'USDT',
        destinationAddress: payload.destinationAddress,
        maskedDestinationAddress: '0x1111...1111',
        quoteExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        status: 'QUOTED',
        simplifiedStatus: { label: 'Quoted', colorClass: 'warn', rawStatus: 'QUOTED' },
      },
    };
  };

  await act(async () => {
    renderer = create(
      React.createElement(MemoryRouter, null, React.createElement(QuickWithdrawModal, { onClose: () => {}, onSuccess: () => {} }))
    );
  });
  await flushMicrotasks();
  const qwFailText = collectText(renderer.toJSON());
  assert(qwFailText.includes('Wallet service unavailable') && qwFailText.includes('Retry'), 'Must fail closed with Retry when fetchWalletOverview fails');
  assert(!findButtonByText(renderer.root, 'Get Official Quote'), 'Quote submission form must stay blocked while wallet verification fails');

  // Recover on Retry -> eligibleWithdrawalCents (3000) governs 100% preset & blocks 40.00 USD
  qwFailWallet = false;
  await act(async () => {
    await findButtonByText(renderer.root, 'Retry').props.onClick();
  });
  await flushMicrotasks();
  await act(async () => {
    findButtonByText(renderer.root, '100%').props.onClick();
  });
  assert.equal(
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.value,
    '30.00',
    '100% preset must respect eligibleWithdrawalCents ($30.00) when lower than availableCents ($60.00)'
  );
  await act(async () => {
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.onChange({ target: { value: '40.00' } });
  });
  await act(async () => {
    await renderer.root.find((n) => n.type === 'form').props.onSubmit({ preventDefault: () => {} });
  });
  assert.equal(qwQuoteCalls, 0, 'Amount above eligibleWithdrawalCents must be blocked client-side before quote API');

  // Account switch during pending confirm -> User A resolve & finally cannot touch User B
  const qwConfirmADeferred = createDeferred();
  const qwSuccessUserB = [];
  handlers.confirmWithdrawalRequest = async () => qwConfirmADeferred.promise;
  await act(async () => {
    renderer.root.findAll((n) => n.type === 'input').find((i) => i.props.type === 'number').props.onChange({ target: { value: '20.00' } });
  });
  await act(async () => {
    await renderer.root.find((n) => n.type === 'form').props.onSubmit({ preventDefault: () => {} });
  });
  assert(collectText(renderer.toJSON()).includes('Authoritative Quote Ready'));
  await act(async () => {
    void findButtonByText(renderer.root, 'Confirm Withdrawal').props.onClick();
  });
  mockAuthState = {
    user: { discordId: 'qw_user_B', username: 'QwB', displayName: 'QW User B', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  await act(async () => {
    renderer.update(
      React.createElement(MemoryRouter, null, React.createElement(QuickWithdrawModal, { onClose: () => {}, onSuccess: (m) => qwSuccessUserB.push(m) }))
    );
  });
  assert(!collectText(renderer.toJSON()).includes('WTH-801'), 'User A quote must disappear immediately on switch to User B');
  await act(async () => {
    qwConfirmADeferred.resolve({ success: true, request: { id: 801, withdrawalRef: 'WTH-801', requestedUsd: '20.00' } });
  });
  await flushMicrotasks();
  assert.equal(qwSuccessUserB.length, 0, 'Late User A withdrawal confirm must NEVER trigger User B onSuccess');
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ QuickWithdrawModal passed all fail-closed & quote isolation checks');

  // ── 8. TASK-005.2: Cross-Component Deferred Isolation (WithdrawModal, WithdrawalHistoryTable, DepositWizard) ──
  console.log('8. Cross-component deferred isolation (WithdrawModal, WithdrawalHistoryTable, DepositWizard)...');
  const wmDeferredA = createDeferred();
  let wmSuccessCalls = [];
  let wmCloseCalls = 0;
  mockAuthState = {
    user: { discordId: 'wm_A', username: 'WmA', displayName: 'WM A', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  handlers.submitWalletWithdrawal = async () => wmDeferredA.promise;
  await act(async () => {
    renderer = create(
      React.createElement(WithdrawModal, {
        isOpen: true,
        onClose: () => { wmCloseCalls++; },
        availableUsd: '$100.00',
        defaultPayoutAddress: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        onSuccess: (msg) => wmSuccessCalls.push(msg),
      })
    );
  });
  await act(async () => {
    renderer.root.find((n) => n.type === 'input' && n.props.type === 'number').props.onChange({ target: { value: '25' } });
  });
  await act(async () => {
    void renderer.root.find((n) => n.type === 'form').props.onSubmit({ preventDefault: () => {} });
  });
  // Switch to User B while User A's withdrawal is in-flight
  mockAuthState = {
    user: { discordId: 'wm_B', username: 'WmB', displayName: 'WM B', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  await act(async () => {
    renderer.update(
      React.createElement(WithdrawModal, {
        isOpen: true,
        onClose: () => { wmCloseCalls++; },
        availableUsd: '$50.00',
        defaultPayoutAddress: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        onSuccess: (msg) => wmSuccessCalls.push(msg),
      })
    );
  });
  const wmDestB = renderer.root.findAll((n) => n.type === 'input' && n.props.type === 'text')[0].props.value;
  assert.equal(wmDestB, '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'User A destination must never leak into User B modal');
  await act(async () => {
    wmDeferredA.reject(new Error('Stale User A error'));
  });
  await flushMicrotasks();
  assert(!collectText(renderer.toJSON()).includes('Stale User A error'), 'User A stale error must NEVER appear on User B modal');
  assert.equal(wmSuccessCalls.length, 0);
  assert.equal(wmCloseCalls, 0);
  await act(async () => { renderer.unmount(); });

  // WithdrawalHistoryTable stale User A resolve/error after switch to User B
  const whDeferredA = createDeferred();
  const whDeferredB = createDeferred();
  mockAuthState = {
    user: { discordId: 'wh_A', username: 'WhA', displayName: 'WH A', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  let whFirstCall = true;
  handlers.fetchWithdrawalHistory = async () => {
    if (whFirstCall) {
      whFirstCall = false;
      return whDeferredA.promise;
    }
    return whDeferredB.promise;
  };
  await act(async () => {
    renderer = create(React.createElement(WithdrawalHistoryTable, { lastUpdated: 1 }));
  });
  mockAuthState = {
    user: { discordId: 'wh_B', username: 'WhB', displayName: 'WH B', roles: ['booster'] },
    status: 'authenticated',
    hasRole: (r) => r === 'booster',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  await act(async () => {
    renderer.update(React.createElement(WithdrawalHistoryTable, { lastUpdated: 1 }));
  });
  await act(async () => {
    whDeferredA.resolve({
      success: true,
      withdrawals: [
        {
          id: 901,
          withdrawalRef: 'LEAK-WTH-A',
          payoutMethod: 'USDT_BEP20',
          requestedUsd: '999.00',
          fixedFeeUsd: '0.30',
          netUsd: '998.70',
          quotedNetPayoutAmount: '998.70',
          quotedCurrency: 'USDT',
          maskedDestinationAddress: '0xAAAA...AAAA',
          canCancel: false,
          createdAt: '2026-03-01T00:00:00.000Z',
          status: 'PAID',
          simplifiedStatus: { label: 'Paid', colorClass: 'ok', rawStatus: 'PAID' },
        },
      ],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });
  await flushMicrotasks();
  assert(!collectText(renderer.toJSON()).includes('LEAK-WTH-A'), 'Late User A withdrawal history must NEVER render under User B');
  await act(async () => {
    whDeferredB.resolve({
      success: true,
      withdrawals: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
  });
  await flushMicrotasks();
  await act(async () => { renderer.unmount(); });

  // DepositWizard deferred submission reject under User A must NEVER pollute User B
  const dwDeferredA = createDeferred();
  let dwSuccessCalls = 0;
  handlers.fetchIrtQuote = async () => ({
    success: true,
    quote: {
      targetUsdCents: 5000,
      adminUsdIrtRate: 95000,
      incomingIrtFeeRate: 0.01,
      baseIrtAmount: 4750000,
      feeIrtAmount: 47500,
      totalIrtAmount: 4797500,
      quoteExpiresAt: new Date(Date.now() + 10 * 60000).toISOString(),
      quoteHash: 'hash-dw-a',
    },
  });
  handlers.uploadReceiptFile = async () => ({ success: true, fileKey: 'receipts/dw-a.png' });
  handlers.submitIrtDepositRequest = async () => dwDeferredA.promise;
  mockAuthState = {
    user: { discordId: 'dw_A', username: 'DwA', displayName: 'DW A', roles: ['advertiser'] },
    status: 'authenticated',
    hasRole: (r) => r === 'advertiser',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  const dwBank = { bankName: 'Saman', cardNumber: '6219-8610-0000-2222', accountHolder: 'G4X Official', isConfigured: true };
  const dwRates = { adminUsdIrtRate: 95000, incomingIrtFeeRate: 0.01, isCryptoActive: true, cryptoLiveCollectionEnabled: true, liveCreditsEnabled: true, quoteTtlMinutes: 15 };
  await act(async () => {
    renderer = create(React.createElement(DepositWizard, { userId: 'dw_A', bankDetails: dwBank, ratesAndPolicies: dwRates, onDepositSuccess: () => { dwSuccessCalls++; } }));
  });
  await act(async () => { findButtonByText(renderer.root, 'Continue').props.onClick(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 340)); });
  const dwInputs = renderer.root.findAll((n) => n.type === 'input' && n.props.type === 'text');
  await act(async () => {
    dwInputs[0].props.onChange({ target: { value: '1234' } });
    dwInputs[1].props.onChange({ target: { value: 'DW-REF-A' } });
    await renderer.root.find((n) => n.type === 'input' && n.props.type === 'file').props.onChange({ target: { files: [{ name: 'r.png', size: 512 }] } });
  });
  await flushMicrotasks();
  await act(async () => { findButtonByText(renderer.root, 'Continue to Review').props.onClick(); });
  await act(async () => { void findButtonByText(renderer.root, 'Confirm & Submit Deposit').props.onClick(); });

  // Switch dw_A -> dw_B before dwDeferredA resolves
  mockAuthState = {
    user: { discordId: 'dw_B', username: 'DwB', displayName: 'DW B', roles: ['advertiser'] },
    status: 'authenticated',
    hasRole: (r) => r === 'advertiser',
    logout: async () => {},
    loginUrl: '/auth/discord',
  };
  await act(async () => {
    renderer.update(React.createElement(DepositWizard, { userId: 'dw_B', bankDetails: dwBank, ratesAndPolicies: dwRates, onDepositSuccess: () => { dwSuccessCalls++; } }));
  });
  await act(async () => {
    dwDeferredA.reject(new Error('Stale Deposit A Error'));
  });
  await flushMicrotasks();
  assert(!collectText(renderer.toJSON()).includes('Stale Deposit A Error'), 'Stale Deposit A error must never display under User B');
  assert.equal(dwSuccessCalls, 0);
  await act(async () => { renderer.unmount(); });
  console.log('   ✓ Cross-component deferred isolation passed');

  console.log('\n✅ ALL TASK-005.1 & TASK-005.2 FRONTEND REMEDIATION TESTS PASSED!\n');
}

runTests().catch((err) => {
  console.error('❌ TASK-005.1 remediation tests failed:', err);
  process.exit(1);
});
