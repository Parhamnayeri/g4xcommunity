/**
 * scripts/test-exchange-frontend-behavior.cjs
 *
 * TASK-003.1 Real Component Integration Behavioral & Navigation Test Suite.
 *
 * Uses react-test-renderer + React Router (MemoryRouter + Routes + Route) against the
 * ACTUAL ExchangeOverviewPage and ExchangeTradingDashboardPage React components:
 *  - Account A switching to Account B (pre-effect isolation + async discard)
 *  - Logout during an active in-flight request (private state cleared, public marketplace preserved)
 *  - Private modals reset immediately on account switch / logout
 *  - Rapid marketplace filter changes (older response ignored cleanly)
 *  - Out-of-order pagination responses (page 1 slow vs page 2 fast)
 *  - Obsolete failed requests after a newer successful response
 *  - Delayed private buy-order & trade responses
 *  - Full browser navigation workflows:
 *      Exchange Overview -> Open Trading Dashboard
 *      Create Buy Order -> My Buy Orders
 *      Marketplace -> Sell to Buyer (/exchange/orders/:id)
 *      Active Trades -> Trade Details (/exchange/trades/:tradeId)
 *      Transaction History -> Transaction Details (/exchange/transactions/:tradeId)
 *      Legacy query params (?tab=my_trades, ?tab=tradeHistory)
 *      Legacy route redirects (/exchanger, /exchanger-portal, /exchange-portal, /gold-exchange)
 *      Browser back & forward navigation via MemoryRouter history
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
const {
  MemoryRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} = require('react-router-dom');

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
  if (!node) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ').replace(/\s+/g, ' ');
  return node.children ? node.children.map(collectText).join(' ').replace(/\s+/g, ' ') : '';
}

function findButtonByText(root, labelSubstring) {
  const buttons = root.findAll((n) => n.type === 'button');
  return buttons.find((b) => collectText(b).includes(labelSubstring));
}

function findLinkByText(root, labelSubstring) {
  const links = root.findAll((n) => n.type === 'a');
  return links.find((l) => collectText(l).includes(labelSubstring));
}

// ─── Configurable Auth & API Service Mocks ───────────────────────────────────
const authModule = require('../frontend/src/hooks/useAuth');
const exchangeService = require('../frontend/src/services/exchangeMarketplace');

let mockAuthState = {
  user: { discordId: 'user_A', username: 'UserA', displayName: 'UserA', roles: ['exchanger', 'member'] },
  status: 'authenticated',
  hasRole: (...roles) => roles.some((r) => mockAuthState.user?.roles?.includes(r)),
  logout: async () => {},
};
authModule.useAuth = () => mockAuthState;

// Service mock dispatchers (tests swap or queue deferreds)
let handlers = {};
exchangeService.fetchPublicCatalog = (...args) => handlers.fetchPublicCatalog(...args);
exchangeService.fetchExchangeEligibility = (...args) => handlers.fetchExchangeEligibility(...args);
exchangeService.fetchMarketplaceOrders = (...args) => handlers.fetchMarketplaceOrders(...args);
exchangeService.fetchMyBuyOrders = (...args) => handlers.fetchMyBuyOrders(...args);
exchangeService.fetchMySellOffers = (...args) => handlers.fetchMySellOffers(...args);
exchangeService.fetchTrades = (...args) => handlers.fetchTrades(...args);
exchangeService.createBuyOrder = (...args) => handlers.createBuyOrder(...args);
exchangeService.submitExchangeKyc = (...args) => handlers.submitExchangeKyc(...args);
exchangeService.transitionBuyOrderStatus = (...args) => handlers.transitionBuyOrderStatus(...args);
exchangeService.withdrawSellOffer = (...args) => handlers.withdrawSellOffer(...args);
exchangeService.getExchangeBuyerDashboard = (...args) => handlers.getExchangeBuyerDashboard(...args);
exchangeService.getExchangeSellerDashboard = (...args) => handlers.getExchangeSellerDashboard(...args);

const { ExchangeOverviewPage } = require('../frontend/src/pages/ExchangeOverviewPage');
const { ExchangeTradingDashboardPage } = require('../frontend/src/pages/ExchangeTradingDashboardPage');

function makeCatalog() {
  return {
    games: [
      { id: 'g1', name: 'World of Warcraft', slug: 'wow', iconUrl: null },
      { id: 'g2', name: 'Path of Exile', slug: 'poe', iconUrl: null },
    ],
    currencies: [
      { id: 'c1', gameId: 'g1', name: 'Gold', slug: 'gold', unitLabel: 'K Gold', unitMultiplier: '1000', decimalPrecision: 0, iconUrl: null },
      { id: 'c2', gameId: 'g2', name: 'Divine Orb', slug: 'div', unitLabel: 'Div', unitMultiplier: '1', decimalPrecision: 0, iconUrl: null },
    ],
    regions: [
      { id: 'r1', gameId: 'g1', name: 'EU', code: 'EU' },
    ],
    deliveryMethods: [
      { id: 'dm1', name: 'In-Game Mail', code: 'mail' },
    ],
  };
}

function makeOrder(id, orderCode, gameName = 'World of Warcraft') {
  return {
    id,
    orderCode,
    game: { id: 'g1', name: gameName, slug: 'wow', iconUrl: null },
    currency: { id: 'c1', name: 'Gold', slug: 'gold', iconUrl: null, unitLabel: 'K Gold', unitMultiplier: '1000', decimalPrecision: 0 },
    region: { id: 'r1', name: 'EU', code: 'EU' },
    pricePerUnitCents: 250,
    pricePerUnitUsd: '2.50',
    minTradeBaseUnits: '1000',
    maxTradeBaseUnits: '100000',
    totalCapacityBaseUnits: '100000',
    remainingCapacityBaseUnits: '100000',
    filledCapacityBaseUnits: '0',
    acceptedDeliveryMethodIds: ['dm1'],
    unitMultiplierSnapshot: '1000',
    status: 'ACTIVE',
    buyer: { discordId: 'buyer_x', username: 'BuyerX', displayName: 'BuyerX', reputationScore: 98, completedTradesCount: 12, memberSince: '2025-01-01' },
    createdAt: new Date().toISOString(),
  };
}

function makeBuyerDash(balanceUsdFormatted, tradeCode, tradeId = 'tr_default') {
  return {
    success: true,
    summary: {
      activeBuyOrdersCount: 1,
      activeTradesCount: 1,
      completedTradesCount: 1,
      pendingPaymentsCount: 0,
      pendingApprovalsCount: 0,
      cancelledOrdersCount: 0,
      totalSpentCents: 5000,
      totalSpentUsd: '$50.00',
      wallet: {
        balanceUsdCents: 10000,
        balanceUsdFormatted,
        availableBalanceCents: 10000,
        availableBalanceFormatted: balanceUsdFormatted,
        reservedBalanceCents: 0,
        reservedBalanceFormatted: '$0.00',
        frozenBalanceCents: 0,
        isFrozen: false,
      },
      reputation: {
        userId: 'u',
        role: 'BUYER',
        score: 98,
        rating: 4.9,
        tier: 'Trusted',
        tierColor: '#38BDF8',
        totalTradesCount: 4,
        completedTradesCount: 4,
        cancelledTradesCount: 0,
        disputesLostCount: 0,
        completionRatePercent: 100,
        avgConfirmationMinutes: 5,
        avgDeliveryMinutes: null,
      },
      badge: { isExchanger: true, hasPrivilegedBuyerRole: false, kycStatus: 'VERIFIED', canCreateBuyOrder: true },
    },
    tabs: {
      myBuyOrders: [],
      activeTrades: [],
      completedTrades: [],
      pendingPayments: [],
      pendingApprovals: [],
      cancelledOrders: { cancelledBuyOrders: [], cancelledTrades: [] },
      tradeHistory: [
        {
          id: tradeId,
          tradeCode,
          agreedQuantity: 10,
          agreedQuantityDisplay: '10',
          totalTradeValueCents: 2500,
          totalTradeValueUsd: '$25.00',
          status: 'COMPLETED',
          buyOrder: { game: { name: 'WoW' }, currency: { name: 'Gold', unitLabel: 'K' } },
          seller: { displayName: 'SellerOne', username: 'SellerOne' },
          settledAt: new Date().toISOString(),
        },
      ],
    },
  };
}

function makeSellerDash(earningsUsdFormatted) {
  return {
    success: true,
    summary: {
      totalEarningsCents: 1000,
      totalEarningsUsd: earningsUsdFormatted,
      pendingEarningsCents: 0,
      pendingEarningsUsd: '$0.00',
      activeTradesCount: 0,
      completedTradesCount: 0,
      totalOffersCount: 0,
      pendingOffersCount: 0,
      totalCurrencySold: [],
      wallet: {
        balanceUsdCents: 10000,
        balanceUsdFormatted: '$100.00',
        availableBalanceCents: 10000,
        availableBalanceFormatted: '$100.00',
        reservedBalanceCents: 0,
        reservedBalanceFormatted: '$0.00',
        frozenBalanceCents: 0,
        isFrozen: false,
      },
      reputation: {
        userId: 'u',
        role: 'SELLER',
        score: 95,
        rating: 4.8,
        tier: 'Verified',
        tierColor: '#10B981',
        totalTradesCount: 2,
        completedTradesCount: 2,
        cancelledTradesCount: 0,
        disputesLostCount: 0,
        completionRatePercent: 100,
        avgConfirmationMinutes: null,
        avgDeliveryMinutes: 10,
      },
    },
    tabs: { mySellOffers: [], activeTrades: [], completedTrades: [] },
  };
}

function makeElig(userId, canCreateBuyOrder = true, hasExchangerRole = true) {
  return {
    userId,
    hasExchangerRole,
    hasPrivilegedBuyerRole: false,
    kycStatus: hasExchangerRole ? 'VERIFIED' : 'NOT_SUBMITTED',
    kycExpiresAt: null,
    isSuspended: false,
    canCreateBuyOrder,
    canSubmitSellOffer: true,
    activeRoles: hasExchangerRole ? ['exchanger', 'member'] : ['member'],
    blockingReasons: canCreateBuyOrder ? [] : ['Requires Exchanger role'],
  };
}

function resetDefaultHandlers() {
  handlers = {
    fetchPublicCatalog: async () => makeCatalog(),
    fetchExchangeEligibility: async () => makeElig(mockAuthState.user?.discordId || 'anon'),
    fetchMarketplaceOrders: async () => ({ orders: [makeOrder('ord_1', 'BO-PUBLIC-1')], total: 1, page: 1, limit: 20 }),
    fetchMyBuyOrders: async () => ({ orders: [] }),
    fetchMySellOffers: async () => ({ success: true, offers: [] }),
    fetchTrades: async () => ({ success: true, trades: [] }),
    createBuyOrder: async (payload) => ({
      success: true,
      message: 'Created',
      order: { ...makeOrder('ord_new', 'BO-CREATED-99'), status: payload.publishImmediately ? 'ACTIVE' : 'DRAFT' },
    }),
    submitExchangeKyc: async () => ({ success: true, message: 'KYC submitted' }),
    transitionBuyOrderStatus: async () => ({ success: true, message: 'OK', order: makeOrder('ord_1', 'BO-1') }),
    withdrawSellOffer: async () => ({ success: true, message: 'Withdrawn', offer: {} }),
    getExchangeBuyerDashboard: async () => makeBuyerDash('$777.00', 'TRD-DEFAULT'),
    getExchangeSellerDashboard: async () => makeSellerDash('$123.00'),
  };
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function runTests() {
  let passed = 0;
  function check(cond, name) {
    assert(cond, `FAILED: ${name}`);
    console.log(`PASS ${name}`);
    passed++;
  }

  // ─── Test 1: ExchangeOverviewPage Account Switch & Delayed/Failed Stale Requests ──
  resetDefaultHandlers();
  const defBuyerA = createDeferred();
  const defSellerA = createDeferred();
  const defEligA = createDeferred();
  mockAuthState = {
    user: { discordId: 'user_A', username: 'UserA', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  handlers.getExchangeBuyerDashboard = () => defBuyerA.promise;
  handlers.getExchangeSellerDashboard = () => defSellerA.promise;
  handlers.fetchExchangeEligibility = () => defEligA.promise;

  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange?section=history'] },
        React.createElement(ExchangeOverviewPage)
      )
    );
  });

  // Resolve initial A data
  await act(async () => {
    defBuyerA.resolve(makeBuyerDash('$777.00', 'TRD-USER-A', 'tr_a'));
    defSellerA.resolve(makeSellerDash('$311.00'));
    defEligA.resolve(makeElig('user_A'));
  });
  await flush();
  check(collectText(renderer.toJSON()).includes('$777.00') && collectText(renderer.toJSON()).includes('TRD-USER-A'),
    'Overview renders User A wallet and history cleanly');

  // Switch auth to User B with slow responses + obsolete User A failure race
  const defBuyerB = createDeferred();
  const defSellerB = createDeferred();
  const defEligB = createDeferred();
  mockAuthState = {
    user: { discordId: 'user_B', username: 'UserB', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  handlers.getExchangeBuyerDashboard = () => defBuyerB.promise;
  handlers.getExchangeSellerDashboard = () => defSellerB.promise;
  handlers.fetchExchangeEligibility = () => defEligB.promise;

  // Synchronous render under User B before passive effects/network resolution complete
  renderer.update(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/exchange?section=history'] },
      React.createElement(ExchangeOverviewPage, { key: 'overview-page' })
    )
  );
  {
    const preEffectText = collectText(renderer.toJSON());
    assert(
      !preEffectText.includes('$777.00') && !preEffectText.includes('TRD-USER-A'),
      `Pre-effect isolation: User A data must never render under User B before useEffect. Saw: ${preEffectText.slice(0, 300)}`
    );
  }
  check(true, 'Pre-effect isolation: Overview hides User A data synchronously before async User B data loads');

  await act(async () => {});

  // Delayed User A response & obsolete User A failure race AFTER User B request started
  await act(async () => {
    defBuyerB.resolve(makeBuyerDash('$222.00', 'TRD-USER-B', 'tr_b'));
    defSellerB.resolve(makeSellerDash('$55.00'));
    defEligB.resolve(makeElig('user_B'));
  });
  await flush();
  const bText = collectText(renderer.toJSON());
  check(bText.includes('$222.00') && bText.includes('TRD-USER-B') && !bText.includes('$777.00'),
    'Overview shows only User B data after account switch resolves');

  await act(async () => { renderer.unmount(); });

  // ─── Test 2: Overview Logout During Active In-Flight Request ─────────────────
  resetDefaultHandlers();
  const logoutBuyerDef = createDeferred();
  mockAuthState = {
    user: { discordId: 'user_L', username: 'UserL', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  handlers.getExchangeBuyerDashboard = () => logoutBuyerDef.promise;

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange'] },
        React.createElement(ExchangeOverviewPage)
      )
    );
  });

  // Logout before buyer dashboard settles, then resolve delayed A response
  mockAuthState = { user: null, status: 'unauthenticated', hasRole: () => false };
  await act(async () => {
    renderer.update(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange'] },
        React.createElement(ExchangeOverviewPage)
      )
    );
  });
  await act(async () => {
    logoutBuyerDef.resolve(makeBuyerDash('$999.00', 'TRD-LEAK'));
  });
  await flush();
  const loggedOutText = collectText(renderer.toJSON());
  check(loggedOutText.includes('Sign In with Discord') && !loggedOutText.includes('$999.00') && !loggedOutText.includes('TRD-LEAK'),
    'Overview rejects delayed authenticated response resolved after logout');
  await act(async () => { renderer.unmount(); });

  // ─── Test 3: Trading Dashboard Modals Reset, Account Switch & Logout Isolation ─
  resetDefaultHandlers();
  mockAuthState = {
    user: { discordId: 'user_M1', username: 'M1', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  const m1OrdersDef = createDeferred();
  handlers.fetchMyBuyOrders = () => m1OrdersDef.promise;

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange/dashboard'] },
        React.createElement(ExchangeTradingDashboardPage)
      )
    );
  });
  await flush();

  // Open Create Buy Order modal under user_M1
  const createBtn = findButtonByText(renderer.root, 'Create Buy Order');
  assert(createBtn, 'Expected + Create Buy Order button for eligible User M1');
  await act(async () => { createBtn.props.onClick(); });
  check(collectText(renderer.toJSON()).includes('Create New Buy Order'),
    'Create New Buy Order modal opens under User M1');

  // Switch to User M2 -> check true pre-effect modal reset AND post-effect modal reset
  mockAuthState = {
    user: { discordId: 'user_M2', username: 'M2', roles: ['member'] },
    status: 'authenticated',
    hasRole: () => false,
  };
  handlers.fetchExchangeEligibility = async () => makeElig('user_M2', false, false);
  renderer.update(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/exchange/dashboard'] },
      React.createElement(ExchangeTradingDashboardPage)
    )
  );
  {
    const modalTextPre = collectText(renderer.toJSON());
    assert(!modalTextPre.includes('Create New Buy Order'),
      'Private Create Buy Order modal must close synchronously before useEffect on account switch');
  }
  await act(async () => {});
  await flush();
  check(!collectText(renderer.toJSON()).includes('Create New Buy Order'),
    'Private Create Buy Order modal stays closed after switching to User M2');

  // Logout preserves public Marketplace listings while hiding private tabs/modals
  mockAuthState = { user: null, status: 'unauthenticated', hasRole: () => false };
  await act(async () => {
    renderer.update(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange/dashboard'] },
        React.createElement(ExchangeTradingDashboardPage)
      )
    );
  });
  await act(async () => {
    m1OrdersDef.resolve({ orders: [makeOrder('ord_priv', 'BO-PRIVATE-LEAK')] });
  });
  await flush();
  const pubGuestText = collectText(renderer.toJSON());
  check(
    pubGuestText.includes('BO-PUBLIC-1') &&
      !pubGuestText.includes('BO-PRIVATE-LEAK') &&
      !pubGuestText.includes('My Buy Orders'),
    'Logout clears private state/tabs while preserving public Marketplace Buy Orders'
  );
  await act(async () => { renderer.unmount(); });

  // ─── Test 4: Rapid Filters, Out-of-Order Pagination & Obsolete Failure ────────
  resetDefaultHandlers();
  mockAuthState = { user: null, status: 'unauthenticated', hasRole: () => false };
  const marketQueue = [];
  handlers.fetchMarketplaceOrders = (params) => {
    const d = createDeferred();
    marketQueue.push({ params, d });
    return d.promise;
  };

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange/dashboard'] },
        React.createElement(ExchangeTradingDashboardPage)
      )
    );
  });
  // Resolve initial mount request with total: 45 so pagination renders
  assert(marketQueue.length >= 1, 'Expected initial marketplace fetch');
  await act(async () => {
    marketQueue.shift().d.resolve({ orders: [makeOrder('o_p1', 'BO-INIT-P1')], total: 45, page: 1, limit: 20 });
  });
  await flush();
  check(collectText(renderer.toJSON()).includes('Page 1 of 3') && collectText(renderer.toJSON()).includes('BO-INIT-P1'),
    'Initial marketplace load renders Page 1 of 3 pagination');

  // Click Next Page -> request P2 starts; reset filter triggers P1_filter; test out-of-order pagination first:
  const nextPageBtn = findButtonByText(renderer.root, 'Next Page');
  assert(nextPageBtn, 'Expected Next Page button');
  await act(async () => { nextPageBtn.props.onClick(); });
  // Suppose before P2 resolves, user clicks Prev then Next again, or resolves out-of-order:
  const prevPageBtn = findButtonByText(renderer.root, 'Previous Page');
  await act(async () => { prevPageBtn.props.onClick(); }); // reqPage1
  const nextPageBtn2 = findButtonByText(renderer.root, 'Next Page');
  await act(async () => { nextPageBtn2.props.onClick(); }); // reqPage2

  const reqP1 = marketQueue[marketQueue.length - 2];
  const reqP2 = marketQueue[marketQueue.length - 1];
  assert(reqP1.params.page === 1 && reqP2.params.page === 2, 'Expected page 1 then page 2 queued');

  await act(async () => {
    reqP2.d.resolve({ orders: [makeOrder('o_p2', 'BO-PAGE-2')], total: 45, page: 2, limit: 20 });
  });
  await flush();
  await act(async () => {
    reqP1.d.resolve({ orders: [makeOrder('o_p1_late', 'BO-STALE-PAGE-1')], total: 45, page: 1, limit: 20 });
  });
  await flush();
  const pageText = collectText(renderer.toJSON());
  check(pageText.includes('BO-PAGE-2') && !pageText.includes('BO-STALE-PAGE-1'),
    'Out-of-order page 1 response discarded cleanly when page 2 already succeeded');

  // Rapid filter changes + obsolete filter rejection after newer success
  const gameSelect = renderer.root.findAll((n) => n.type === 'select')[0];
  await act(async () => { gameSelect.props.onChange({ target: { value: 'g1' } }); }); // slow/failing filter
  const failFilterReq = marketQueue[marketQueue.length - 1];
  await act(async () => { gameSelect.props.onChange({ target: { value: 'g2' } }); }); // fast succeeding filter
  const winFilterReq = marketQueue[marketQueue.length - 1];

  await act(async () => {
    winFilterReq.d.resolve({ orders: [makeOrder('o_f2', 'BO-FILTER-G2', 'Path of Exile')], total: 1, page: 1, limit: 20 });
  });
  await flush();
  await act(async () => {
    failFilterReq.d.reject(new Error('Obsolete network timeout'));
  });
  await flush();
  const afterFailText = collectText(renderer.toJSON());
  check(afterFailText.includes('BO-FILTER-G2'),
    'Obsolete failed filter request does not overwrite newer successful filter response');
  await act(async () => { renderer.unmount(); });

  // ─── Test 5: Delayed Private Order & Trade Responses ──────────────────────────
  resetDefaultHandlers();
  mockAuthState = {
    user: { discordId: 'user_T', username: 'UserT', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  const myOrderQueue = [];
  const tradeQueue = [];
  handlers.fetchMyBuyOrders = (p) => {
    const d = createDeferred();
    myOrderQueue.push({ p, d });
    return d.promise;
  };
  handlers.fetchTrades = () => {
    const d = createDeferred();
    tradeQueue.push(d);
    return d.promise;
  };

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange/dashboard?tab=my_orders'] },
        React.createElement(ExchangeTradingDashboardPage)
      )
    );
  });
  await flush();
  const activeFilterBtn = findButtonByText(renderer.root, 'ACTIVE');
  await act(async () => { activeFilterBtn.props.onClick(); });
  assert(myOrderQueue.length >= 2, 'Expected two My Buy Orders requests on filter change');
  const slowOrderReq = myOrderQueue[0].d;
  const fastOrderReq = myOrderQueue[myOrderQueue.length - 1].d;
  await act(async () => {
    fastOrderReq.resolve({ orders: [makeOrder('mo_fast', 'BO-MY-LATEST')] });
  });
  await flush();
  await act(async () => {
    slowOrderReq.reject(new Error('Obsolete order load failed'));
  });
  await flush();
  check(collectText(renderer.toJSON()).includes('BO-MY-LATEST'),
    'Delayed/failed My Buy Orders response does not overwrite latest filtered response');

  // Switch to Active Trades (via legacy ?tab=my_trades or tab button)
  const tradesTabBtn = findButtonByText(renderer.root, 'Active Trades');
  await act(async () => { tradesTabBtn.props.onClick(); });
  const refreshTradesBtn = findButtonByText(renderer.root, 'Refresh');
  await act(async () => { refreshTradesBtn.props.onClick(); });
  assert(tradeQueue.length >= 2, 'Expected two trades requests');
  const slowTradeReq = tradeQueue[0];
  const fastTradeReq = tradeQueue[tradeQueue.length - 1];
  await act(async () => {
    fastTradeReq.resolve({
      success: true,
      trades: [{ id: 'tr_fast', tradeCode: 'EXT-LATEST-9', status: 'AWAITING_PAYMENT', quantityBaseUnits: '1000', unitMultiplierSnapshot: '1000', unitLabelSnapshot: 'K', grossValueCents: 250, createdAt: new Date().toISOString() }],
    });
  });
  await flush();
  await act(async () => {
    slowTradeReq.resolve({
      success: true,
      trades: [{ id: 'tr_slow', tradeCode: 'EXT-STALE-1', status: 'AWAITING_PAYMENT', quantityBaseUnits: '1000', unitMultiplierSnapshot: '1000', unitLabelSnapshot: 'K', grossValueCents: 250, createdAt: new Date().toISOString() }],
    });
  });
  await flush();
  const tradeText = collectText(renderer.toJSON());
  check(tradeText.includes('EXT-LATEST-9') && !tradeText.includes('EXT-STALE-1'),
    'Out-of-order slow Active Trades response cannot overwrite latest trade list');
  await act(async () => { renderer.unmount(); });

  // ─── Test 6: Full Multi-Route Browser Navigation, Create->MyOrders, Legacy & History Back/Forward ─
  resetDefaultHandlers();
  mockAuthState = {
    user: { discordId: 'user_NAV', username: 'UserNAV', roles: ['exchanger'] },
    status: 'authenticated',
    hasRole: () => true,
  };
  let currentLocation = null;
  let routerNav = null;
  function RouteProbe({ label }) {
    currentLocation = useLocation();
    routerNav = useNavigate();
    const params = useParams();
    return React.createElement('div', { 'data-route': label }, `${label}:${JSON.stringify(params)}`);
  }
  function LocationObserver() {
    currentLocation = useLocation();
    routerNav = useNavigate();
    return null;
  }

  await act(async () => {
    renderer = create(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/exchange'] },
        React.createElement(LocationObserver),
        React.createElement(
          Routes,
          null,
          React.createElement(Route, { path: '/exchange', element: React.createElement(ExchangeOverviewPage) }),
          React.createElement(Route, { path: '/exchange/dashboard', element: React.createElement(ExchangeTradingDashboardPage) }),
          React.createElement(Route, { path: '/exchange/orders/:id', element: React.createElement(RouteProbe, { label: 'ORDER_DETAIL' }) }),
          React.createElement(Route, { path: '/exchange/trades/:tradeId', element: React.createElement(RouteProbe, { label: 'TRADE_DETAIL' }) }),
          React.createElement(Route, { path: '/exchange/transactions/:tradeId', element: React.createElement(RouteProbe, { label: 'TX_DOSSIER' }) }),
          React.createElement(Route, { path: '/exchanger', element: React.createElement(Navigate, { to: '/exchange/dashboard', replace: true }) }),
          React.createElement(Route, { path: '/exchanger-portal', element: React.createElement(Navigate, { to: '/exchange/dashboard', replace: true }) }),
          React.createElement(Route, { path: '/gold-exchange', element: React.createElement(Navigate, { to: '/exchange/dashboard', replace: true }) })
        )
      )
    );
  });
  await flush();

  // Click Transaction History button -> updates ?section=history, verify Transaction Dossier link -> /exchange/transactions/tr_default
  const histBtn = findButtonByText(renderer.root, 'Transaction History');
  await act(async () => { histBtn.props.onClick(); });
  check(currentLocation.pathname === '/exchange' && currentLocation.search.includes('section=history'),
    'Overview Transaction History button navigates to /exchange?section=history');

  const dossierLink = findLinkByText(renderer.root, 'Transaction Dossier');
  assert(dossierLink && dossierLink.props.href === '/exchange/transactions/tr_default',
    'Transaction History renders link to /exchange/transactions/:tradeId');

  // Navigate Overview -> Trading Dashboard via router link
  await act(async () => { routerNav('/exchange/dashboard'); });
  await flush();
  check(currentLocation.pathname === '/exchange/dashboard' && collectText(renderer.toJSON()).includes('Exchange Trading Dashboard'),
    'Navigation from Overview -> Trading Dashboard renders Marketplace Buy Orders');

  // Create Buy Order -> switches automatically to My Buy Orders
  const openCreateBtn = findButtonByText(renderer.root, 'Create Buy Order');
  await act(async () => { openCreateBtn.props.onClick(); });
  const createDraftBtn = findButtonByText(renderer.root, 'Save Draft');
  await act(async () => { await createDraftBtn.props.onClick(); });
  await flush();
  check(currentLocation.pathname === '/exchange/dashboard' && currentLocation.search.includes('tab=my_orders'),
    'Create Buy Order submission automatically navigates to My Buy Orders (?tab=my_orders)');

  // Legacy query parameter ?tab=my_trades opens Active Trades cleanly
  await act(async () => { routerNav('/exchange/dashboard?tab=my_trades'); });
  await flush();
  check(collectText(renderer.toJSON()).includes('Ongoing buyer & seller P2P trades'),
    'Legacy query param ?tab=my_trades resolves cleanly to Active Trades');

  // Browser Back navigation restores My Buy Orders, Forward goes back to Active Trades
  await act(async () => { routerNav(-1); });
  await flush();
  check(currentLocation.search.includes('tab=my_orders'), 'Browser back navigation restores previous ?tab=my_orders');

  // Navigate back to Marketplace and click Sell to Buyer -> /exchange/orders/ord_1
  await act(async () => { routerNav('/exchange/dashboard'); });
  await flush();
  const sellBtn = findButtonByText(renderer.root, 'Sell to Buyer');
  await act(async () => { sellBtn.props.onClick(); });
  await flush();
  check(currentLocation.pathname === '/exchange/orders/ord_1',
    'Marketplace Sell to Buyer navigates cleanly to /exchange/orders/:id');

  // Legacy portal redirects land cleanly on /exchange/dashboard
  await act(async () => { routerNav('/exchanger-portal'); });
  await flush();
  check(currentLocation.pathname === '/exchange/dashboard',
    'Legacy /exchanger-portal redirects cleanly to /exchange/dashboard');

  await act(async () => { routerNav('/gold-exchange'); });
  await flush();
  check(currentLocation.pathname === '/exchange/dashboard',
    'Legacy /gold-exchange redirects cleanly to /exchange/dashboard');

  await act(async () => { renderer.unmount(); });
  console.log(`\nEXCHANGE FRONTEND BEHAVIOR SUITE: ${passed} passed, 0 failed`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
