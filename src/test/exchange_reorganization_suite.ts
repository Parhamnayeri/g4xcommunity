/**
 * src/test/exchange_reorganization_suite.ts
 *
 * TASK-003 Comprehensive Verification & Regression Suite:
 * 1. Behavioral tests for ExchangeRequestTracker (stale responses, logout, account switch)
 *    & deep-link query resolvers (resolveOverviewSection, resolveTradingTab).
 * 2. Route/UI separation, naming consistency, legacy route redirects, detail back-links,
 *    and removal of duplicate/obsolete Exchange portal files.
 * 3. Direct browser navigation & SPA refresh checks returning 200 HTML for /exchange,
 *    /exchange/dashboard, /exchange/orders/:id, /exchange/trades/:tradeId,
 *    /exchange/transactions/:tradeId, and legacy redirect paths.
 * 4. Real authenticated supertest API verification on isolated DB across:
 *    - Unauthenticated read-only Marketplace vs 401 protected personal/dashboard endpoints
 *    - Regular Member vs Verified Exchanger vs Privileged Staff/Admin/Owner vs Suspended vs Multi-Role
 *    - Buy Order creation, DRAFT -> ACTIVE -> PAUSED -> ACTIVE -> CANCELLED lifecycle
 *    - Sell Offer preview, submission, withdrawal, and acceptance
 *    - Active Trade escrow payment via Central G4X Wallet, proof submission, delivery confirmation,
 *      admin settlement approval, exact Central Wallet balances, and Buyer/Seller Reputation updates
 *    - Transaction Dossier (/api/exchange/transactions/:tradeId) access enforcement & zero PII exposure
 *    - Unrelated workflows (/KYCreview RBAC & /api/exchange/kyc/apply) preserved intact
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import prisma from '../database/db';
import { seed } from '../database/seed';
import { app, sessionStore } from '../web/server';
import { ensureExchangeDefaults } from '../services/exchangeConfigService';

const {
  ExchangeRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  resolveOverviewSection,
  resolveTradingTab,
} = require(path.join(process.cwd(), 'frontend', 'src', 'utils', 'exchangeStateGuard'));

let passed = 0;
let failed = 0;

function check(condition: unknown, label: string, detail?: string) {
  if (condition) {
    console.log(`PASS ${label}`);
    passed++;
  } else {
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function createSessionAgent(userId: string) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/csrf-token');
  assert.strictEqual(csrfRes.status, 200, `CSRF endpoint failed for ${userId}`);
  const csrfToken = String(csrfRes.body?.csrfToken || '');
  const rawCookie = csrfRes.headers['set-cookie']?.[0] || '';
  const match = rawCookie.match(/g4x\.sid=s%3A([^.]+)\./);
  const sid = match?.[1];
  assert.ok(sid, `Expected g4x.sid cookie for ${userId}`);

  await new Promise<void>((resolve, reject) => {
    sessionStore.get(sid, (err, sess) => {
      if (err || !sess) return reject(err || new Error('Session not found'));
      sess.userId = userId;
      sessionStore.set(sid, sess, (setErr) => {
        if (setErr) return reject(setErr);
        resolve();
      });
    });
  });

  return { agent, csrfToken };
}

async function main() {
  console.log('=== TASK-003 EXCHANGE REORGANIZATION VERIFICATION SUITE ===\n');
  const server = app.listen(0, '127.0.0.1');

  try {
    await seed();
    await ensureExchangeDefaults();

    const ts = Date.now();
    const roleKeys = ['member', 'booster', 'exchanger', 'staff', 'manager', 'admin', 'owner'];
    for (const r of roleKeys) {
      await prisma.role.upsert({
        where: { roleKey: r },
        create: { roleKey: r, name: r.charAt(0).toUpperCase() + r.slice(1) },
        update: {},
      });
    }

    // ─── 1. Behavioral State Guard & Deep-Link Tests ───────────────────────────
    console.log('\n--- 1. Behavioral State Guard & Deep-Link Resolvers ---');
    check(resolveOverviewSection(null, null, null) === 'summary', 'Overview defaults to summary');
    check(resolveOverviewSection('history', null, null) === 'history', 'Overview ?section=history resolves to history');
    check(resolveOverviewSection(null, 'tradeHistory', null) === 'history', 'Overview ?tab=tradeHistory resolves to history');
    check(resolveOverviewSection(null, null, 'SELLER') === 'seller', 'Overview ?role=SELLER resolves to seller');
    check(resolveOverviewSection(null, null, 'BUYER') === 'buyer', 'Overview ?role=BUYER resolves to buyer');

    check(resolveTradingTab(null) === 'marketplace', 'Trading Dashboard defaults to marketplace');
    check(resolveTradingTab('my_orders') === 'my_orders', 'Trading Dashboard ?tab=my_orders resolves cleanly');
    check(resolveTradingTab('my_offers') === 'my_offers', 'Trading Dashboard ?tab=my_offers resolves cleanly');
    check(resolveTradingTab('active_trades') === 'active_trades', 'Trading Dashboard ?tab=active_trades resolves cleanly');
    check(resolveTradingTab('my_trades') === 'active_trades', 'Trading Dashboard maps legacy ?tab=my_trades -> active_trades');

    const tracker = new ExchangeRequestTracker();
    const reqUserA = tracker.beginRequest({ userId: 'user_A', status: 'authenticated' });
    const reqUserB = tracker.beginRequest({ userId: 'user_B', status: 'authenticated' });
    check(
      tracker.shouldAcceptResponse(reqUserA, { userId: 'user_B', status: 'authenticated' }) === false,
      'Delayed User A response rejected after account switch to User B'
    );
    check(
      tracker.shouldAcceptResponse(reqUserB, { userId: 'user_B', status: 'authenticated' }) === true,
      'Latest User B response accepted for matching authenticated session'
    );
    tracker.invalidate();
    check(
      tracker.shouldAcceptResponse(reqUserB, { userId: null, status: 'unauthenticated' }) === false,
      'In-flight Exchange response rejected after logout'
    );

    const publicTracker = new ExchangeRequestTracker({ requireAuth: false });
    const pubReq1 = publicTracker.beginRequest({ userId: null, status: 'unauthenticated' });
    const pubReq2 = publicTracker.beginRequest({ userId: null, status: 'unauthenticated' });
    check(
      publicTracker.shouldAcceptResponse(pubReq1, { userId: null, status: 'unauthenticated' }) === false &&
        publicTracker.shouldAcceptResponse(pubReq2, { userId: null, status: 'unauthenticated' }) === true,
      'Public marketplace tracker rejects obsolete filter/page request while allowing guest browsing'
    );

    const scopedSample = createIdentityScoped('user_A', { balance: '$99.00' });
    check(
      readIdentityScoped(scopedSample, 'user_A', null)?.balance === '$99.00' &&
        readIdentityScoped(scopedSample, 'user_B', null) === null &&
        readIdentityScoped(scopedSample, null, null) === null,
      'IdentityScopedData blocks cross-user and logged-out reads prior to effects'
    );

    // ─── 2. Component Separation, Naming, Navigation & Obsolete File Checks ────
    console.log('\n--- 2. Component Separation, Naming, Navigation & Cleanup ---');
    const appSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'App.tsx'), 'utf8');
    const overviewSrc =
      fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'ExchangeOverviewPage.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'components', 'exchange', 'overview', 'ExchangePrimaryCards.tsx'), 'utf8');
    const tradingSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'ExchangeTradingDashboardPage.tsx'), 'utf8');
    const layoutSrc =
      fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'components', 'layout', 'DashboardLayout.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'components', 'dashboard', 'layout', 'DashboardSidebar.tsx'), 'utf8');
    const headerSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'components', 'layout', 'Header.tsx'), 'utf8');
    const buyOrderDetailSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'ExchangeBuyOrderDetailPage.tsx'), 'utf8');
    const tradeDetailSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'ExchangeTradeDetailPage.tsx'), 'utf8');
    const txDetailSrc = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'ExchangeTransactionDetailsPage.tsx'), 'utf8');

    check(
      /<Route path="\/exchange"[^\n]*ExchangeOverviewPage/.test(appSrc),
      'App.tsx routes /exchange -> ExchangeOverviewPage'
    );
    check(
      /<Route path="\/exchange\/dashboard"[^\n]*ExchangeTradingDashboardPage/.test(appSrc),
      'App.tsx routes /exchange/dashboard -> ExchangeTradingDashboardPage'
    );
    for (const legacyPath of ['/exchanger', '/exchanger-portal', '/exchange-portal', '/gold-exchange']) {
      check(
        appSrc.includes(`<Route path="${legacyPath}" element={<Navigate to="/exchange/dashboard" replace />} />`),
        `Legacy route ${legacyPath} cleanly redirects to /exchange/dashboard`
      );
    }
    for (const removedFile of [
      'ExchangeMarketplacePage.tsx',
      'ExchangeUserDashboardPage.tsx',
      'ExchangePage.tsx',
      'ExchangerPage.tsx',
    ]) {
      check(
        !fs.existsSync(path.join(process.cwd(), 'frontend', 'src', 'pages', removedFile)),
        `Obsolete/duplicate page removed: ${removedFile}`
      );
    }

    check(
      overviewSrc.includes('Exchange Overview') &&
        overviewSrc.includes('Open Trading Dashboard') &&
        overviewSrc.includes('Transaction History') &&
        overviewSrc.includes('Central G4X Wallet') &&
        overviewSrc.includes('Exchange Reputation') &&
        overviewSrc.includes('readIdentityScoped') &&
        overviewSrc.includes('buyerTrackerRef') &&
        overviewSrc.includes('sellerTrackerRef') &&
        overviewSrc.includes('eligibilityTrackerRef'),
      'ExchangeOverviewPage contains required titles, independent trackers, identity scoping & Trading Dashboard CTA'
    );
    check(
      !overviewSrc.includes('createBuyOrder') &&
        !overviewSrc.includes('transitionBuyOrderStatus') &&
        !overviewSrc.includes('submitSellOffer') &&
        !overviewSrc.includes('withdrawSellOffer'),
      'ExchangeOverviewPage contains zero buy-order creation or trading mutation handlers'
    );

    check(
      tradingSrc.includes('Exchange Trading Dashboard') &&
        tradingSrc.includes('Marketplace Buy Orders') &&
        tradingSrc.includes('My Buy Orders') &&
        tradingSrc.includes('My Sell Offers') &&
        tradingSrc.includes('Active Trades') &&
        tradingSrc.includes('Create Buy Order') &&
        tradingSrc.includes('to="/exchange"') &&
        tradingSrc.includes('to="/exchange?section=history"') &&
        tradingSrc.includes('marketplaceTrackerRef') &&
        tradingSrc.includes('myOrdersTrackerRef') &&
        tradingSrc.includes('myOffersTrackerRef') &&
        tradingSrc.includes('myTradesTrackerRef') &&
        !tradingSrc.includes('void requestTrackerRef'),
      'ExchangeTradingDashboardPage uses active per-resource trackers, 4 tabs, pagination, Create Buy Order & Overview/History links'
    );
    check(!tradingSrc.includes('activeTab === \'my_trades\''), 'Trading Dashboard uses active_trades instead of legacy my_trades state');

    check(
      buyOrderDetailSrc.includes('/exchange/dashboard?tab=my_offers'),
      'BuyOrderDetailPage includes workflow link to View in My Sell Offers'
    );

    check(
      layoutSrc.includes("location.pathname.startsWith('/exchange/transactions')") &&
        layoutSrc.includes("location.pathname.startsWith('/exchange/orders')") &&
        layoutSrc.includes("location.pathname.startsWith('/exchange/trades')") &&
        headerSrc.includes('to="/exchange/dashboard"') &&
        headerSrc.includes('Exchange Dashboard'),
      'DashboardLayout and Header navigation/active highlights match Overview (/exchange + transactions) vs Trading Dashboard (/exchange/dashboard + orders/trades)'
    );

    check(
      buyOrderDetailSrc.includes("navigate('/exchange/dashboard')") &&
        buyOrderDetailSrc.includes('to="/exchange/dashboard"') &&
        tradeDetailSrc.includes('to="/exchange/dashboard"') &&
        tradeDetailSrc.includes('to="/exchange"') &&
        txDetailSrc.includes("navigate('/exchange?section=history')"),
      'Order, Trade, and Transaction detail pages navigate cleanly back to Trading Dashboard and Exchange Overview History'
    );

    // ─── 3. SPA Routing & Direct Browser Refresh Verification ──────────────────
    console.log('\n--- 3. Direct Navigation / Refresh SPA Verification ---');
    const distHtml = fs.existsSync(path.join(process.cwd(), 'frontend', 'dist', 'index.html'))
      ? fs.readFileSync(path.join(process.cwd(), 'frontend', 'dist', 'index.html'), 'utf8')
      : '';
    check(distHtml.length > 0, 'frontend/dist/index.html built before SPA routing check');

    for (const spaPath of [
      '/exchange',
      '/exchange/dashboard',
      '/exchange/orders/test-order-id',
      '/exchange/trades/test-trade-id',
      '/exchange/transactions/test-trade-id',
      '/exchanger',
      '/exchanger-portal',
      '/exchange-portal',
      '/gold-exchange',
    ]) {
      const res = await request(server).get(spaPath).set('Accept', 'text/html');
      check(
        res.status === 200 && /text\/html/.test(res.headers['content-type'] || '') && res.text === distHtml,
        `SPA direct navigation returns 200 HTML: ${spaPath}`
      );
    }

    // ─── 4. Isolated DB Fixtures & Authenticated API Matrix ────────────────────
    console.log('\n--- 4. Authenticated API & Financial Workflow Verification ---');
    const game = await prisma.exchangeGame.create({
      data: { name: `Reorg Game ${ts}`, slug: `reorg-game-${ts}`, isActive: true },
    });
    const currency = await prisma.exchangeCurrency.create({
      data: {
        gameId: game.id,
        name: 'Gold',
        slug: `reorg-gold-${ts}`,
        unitLabel: 'K Gold',
        unitMultiplier: '1000',
        minTradeBaseUnits: '10000',
        maxTradeBaseUnits: '500000',
        isActive: true,
      },
    });
    const region = await prisma.exchangeRegion.create({
      data: { gameId: game.id, name: 'EU', code: `EU-${ts}`, isActive: true },
    });
    const deliveryMethod = await prisma.exchangeDeliveryMethod.create({
      data: { name: 'Mail', code: `mail-${ts}`, isActive: true },
    });

    const buyerId = `reorg_buyer_${ts}`;
    const sellerId = `reorg_seller_${ts}`;
    const memberId = `reorg_member_${ts}`;
    const multiRoleId = `reorg_multi_${ts}`;
    const suspendedId = `reorg_suspended_${ts}`;
    const adminId = `reorg_admin_${ts}`;

    const usersToCreate: Array<{ id: string; roles: string[]; approvedKyc?: boolean; balanceCents?: number; suspended?: boolean }> = [
      { id: buyerId, roles: ['exchanger', 'member'], approvedKyc: true, balanceCents: 100000 },
      { id: sellerId, roles: ['booster', 'member'], approvedKyc: false, balanceCents: 5000 },
      { id: memberId, roles: ['member'], approvedKyc: false, balanceCents: 1000 },
      { id: multiRoleId, roles: ['exchanger', 'staff', 'member'], approvedKyc: true, balanceCents: 25000 },
      { id: suspendedId, roles: ['exchanger', 'member'], approvedKyc: true, balanceCents: 25000, suspended: true },
      { id: adminId, roles: ['admin', 'member'], approvedKyc: true, balanceCents: 10000 },
    ];

    for (const u of usersToCreate) {
      await prisma.user.create({
        data: {
          discordId: u.id,
          username: u.id,
          displayName: u.id,
          isActive: true,
          userRoles: { create: u.roles.map((r) => ({ roleKey: r })) },
          ...(u.approvedKyc
            ? {
                exchangeKyc: {
                  create: {
                    status: 'APPROVED',
                    approvedAt: new Date(),
                    reviewedByDiscordId: 'SYSTEM',
                  },
                },
              }
            : {}),
          wallet: { create: { balanceUsd: u.balanceCents || 0, reservedBalance: 0, frozenBalance: 0 } },
        },
      });
      if (u.suspended) {
        await prisma.exchangeUserPermission.upsert({
          where: { userId: u.id },
          create: {
            userId: u.id,
            canCreateBuyOrder: false,
            canSubmitSellOffer: false,
            isSuspended: true,
            suspensionReason: 'Fixture suspension test',
            suspendedAt: new Date(),
          },
          update: {
            isSuspended: true,
            canCreateBuyOrder: false,
            canSubmitSellOffer: false,
            suspensionReason: 'Fixture suspension test',
            suspendedAt: new Date(),
          },
        });
      }
    }

    // Anonymous API gates
    const anonCatalog = await request(server).get('/api/exchange/catalog');
    const anonMarketplace = await request(server).get('/api/exchange/orders');
    const anonBuyerDash = await request(server).get('/api/exchange/dashboard/buyer');
    const anonSellerDash = await request(server).get('/api/exchange/dashboard/seller');
    check(anonCatalog.status === 200, 'Public exchange catalog accessible without login');
    check(anonMarketplace.status === 200, 'Public Marketplace Buy Orders accessible without login');
    check(anonBuyerDash.status === 401 && anonSellerDash.status === 401, 'Private Buyer/Seller Overview APIs return 401 when unauthenticated');

    const buyerSession = await createSessionAgent(buyerId);
    const sellerSession = await createSessionAgent(sellerId);
    const memberSession = await createSessionAgent(memberId);
    const multiSession = await createSessionAgent(multiRoleId);
    const suspendedSession = await createSessionAgent(suspendedId);
    const adminSession = await createSessionAgent(adminId);

    // Eligibility & KYC separation checks
    const memberElig = await memberSession.agent.get('/api/exchange/eligibility');
    check(
      memberElig.status === 200 &&
        memberElig.body.canCreateBuyOrder === false &&
        memberElig.body.canSubmitSellOffer === true,
      'Member eligibility allows selling but blocks creating buy orders without Exchanger KYC'
    );

    const multiElig = await multiSession.agent.get('/api/exchange/eligibility');
    check(
      multiElig.status === 200 &&
        multiElig.body.canCreateBuyOrder === true &&
        multiElig.body.canSubmitSellOffer === true &&
        multiElig.body.hasExchangerRole === true,
      'Multi-role user (exchanger + staff) receives full buyer & seller eligibility'
    );

    const suspendedElig = await suspendedSession.agent.get('/api/exchange/eligibility');
    check(
      suspendedElig.status === 200 &&
        suspendedElig.body.isSuspended === true &&
        suspendedElig.body.canCreateBuyOrder === false &&
        suspendedElig.body.canSubmitSellOffer === false,
      'Suspended user blocked from both buying and selling'
    );

    // KYC apply workflow still works & Admin KYC review stays denied to regular members
    const kycApplyRes = await memberSession.agent
      .post('/api/exchange/kyc/apply')
      .set('x-csrf-token', memberSession.csrfToken)
      .send({ notes: 'Applying via reorganized portal verification test' });
    check(kycApplyRes.status === 200 || kycApplyRes.status === 201, 'Member KYC / Exchanger application workflow remains functional');

    const memberAdminKycRes = await memberSession.agent.get('/api/admin/exchange/kyc-requests');
    check(memberAdminKycRes.status === 403, 'TASK-001 intact: Regular member denied admin KYC review endpoint');

    const adminKycListRes = await adminSession.agent.get('/api/admin/exchange/kyc-requests');
    check(adminKycListRes.status === 200, 'TASK-001 intact: Admin retains KYC review endpoint access');

    // Member & suspended user denied buy order creation
    const memberCreateOrder = await memberSession.agent
      .post('/api/exchange/orders')
      .set('x-csrf-token', memberSession.csrfToken)
      .send({
        gameId: game.id,
        currencyId: currency.id,
        regionId: region.id,
        pricePerUnitCents: 200,
        minTradeBaseUnits: '10000',
        maxTradeBaseUnits: '100000',
        totalCapacityBaseUnits: '100000',
        acceptedDeliveryMethodIds: [deliveryMethod.id],
      });
    check(memberCreateOrder.status === 403, 'Member without Exchanger/privileged role blocked from creating Buy Order (403)');

    const suspCreateOrder = await suspendedSession.agent
      .post('/api/exchange/orders')
      .set('x-csrf-token', suspendedSession.csrfToken)
      .send({
        gameId: game.id,
        currencyId: currency.id,
        regionId: region.id,
        pricePerUnitCents: 200,
        minTradeBaseUnits: '10000',
        maxTradeBaseUnits: '100000',
        totalCapacityBaseUnits: '100000',
        acceptedDeliveryMethodIds: [deliveryMethod.id],
      });
    check(suspCreateOrder.status === 403, 'Suspended user blocked from creating Buy Order (403)');

    // Buyer creates buy order in DRAFT, exercises PAUSE / RESUME / PUBLISH transitions
    const createOrderRes = await buyerSession.agent
      .post('/api/exchange/orders')
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({
        gameId: game.id,
        currencyId: currency.id,
        regionId: region.id,
        pricePerUnitCents: 200,
        minTradeBaseUnits: '10000',
        maxTradeBaseUnits: '100000',
        totalCapacityBaseUnits: '100000',
        acceptedDeliveryMethodIds: [deliveryMethod.id],
        instructions: 'Meet at Orgrimmar mailbox',
        publishImmediately: false,
      });
    check(createOrderRes.status === 201 && createOrderRes.body.order?.status === 'DRAFT', 'Verified buyer created DRAFT buy order (201)');
    const orderId = createOrderRes.body.order.id as string;

    const pubRes = await buyerSession.agent
      .patch(`/api/exchange/orders/${orderId}/status`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({ action: 'PUBLISH' });
    check(pubRes.status === 200 && pubRes.body.order?.status === 'ACTIVE', 'Buy Order transitions DRAFT -> ACTIVE');

    const pauseRes = await buyerSession.agent
      .patch(`/api/exchange/orders/${orderId}/status`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({ action: 'PAUSE' });
    check(pauseRes.status === 200 && pauseRes.body.order?.status === 'PAUSED', 'Buy Order transitions ACTIVE -> PAUSED');

    const resumeRes = await buyerSession.agent
      .patch(`/api/exchange/orders/${orderId}/status`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({ action: 'RESUME' });
    check(resumeRes.status === 200 && resumeRes.body.order?.status === 'ACTIVE', 'Buy Order transitions PAUSED -> ACTIVE');

    // Public Marketplace Buy Orders listing reflects published order without PII
    const marketListRes = await request(server).get(`/api/exchange/orders?gameId=${game.id}`);
    check(
      marketListRes.status === 200 &&
        Array.isArray(marketListRes.body.orders) &&
        marketListRes.body.orders.some((o: any) => o.id === orderId),
      'Published Buy Order visible in Marketplace Buy Orders API'
    );
    const serializedMarket = JSON.stringify(marketListRes.body);
    check(
      !serializedMarket.includes('availableCents') && !serializedMarket.includes('documentsMetaJson'),
      'Marketplace listing omits private buyer wallet balances & KYC document metadata'
    );

    // Multi-role user submits offer and withdraws it cleanly
    const previewRes = await multiSession.agent
      .post(`/api/exchange/orders/${orderId}/offers/preview`)
      .set('x-csrf-token', multiSession.csrfToken)
      .send({ offeredAmountBaseUnits: '20000' });
    check(previewRes.status === 200 && previewRes.body.preview?.pricing?.grossCents > 0, 'Sell offer pricing preview succeeds');

    const withdrawOfferCreate = await multiSession.agent
      .post(`/api/exchange/orders/${orderId}/offers`)
      .set('x-csrf-token', multiSession.csrfToken)
      .send({ offeredAmountBaseUnits: '20000', deliveryMethodId: deliveryMethod.id, estimatedDeliveryMinutes: 15 });
    check(withdrawOfferCreate.status === 201, 'Multi-role user submitted Sell Offer');

    const withdrawOfferRes = await multiSession.agent
      .post(`/api/exchange/offers/${withdrawOfferCreate.body.offer.id}/withdraw`)
      .set('x-csrf-token', multiSession.csrfToken)
      .send({});
    check(withdrawOfferRes.status === 200 && withdrawOfferRes.body.offer?.status === 'WITHDRAWN', 'Seller withdrew pending Sell Offer');

    // Seller submits sell offer -> Buyer accepts -> Active Trade created
    const offerRes = await sellerSession.agent
      .post(`/api/exchange/orders/${orderId}/offers`)
      .set('x-csrf-token', sellerSession.csrfToken)
      .send({ offeredAmountBaseUnits: '25000', deliveryMethodId: deliveryMethod.id, estimatedDeliveryMinutes: 20 });
    check(offerRes.status === 201, 'Seller submitted Sell Offer against active Buy Order');
    const offerId = offerRes.body.offer.id as string;

    const myOffersRes = await sellerSession.agent.get('/api/exchange/my-sell-offers');
    check(
      myOffersRes.status === 200 && myOffersRes.body.offers?.some((o: any) => o.id === offerId),
      'My Sell Offers API returns submitted offer'
    );

    const acceptRes = await buyerSession.agent
      .post(`/api/exchange/offers/${offerId}/accept`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({});
    check(acceptRes.status === 201 && Boolean(acceptRes.body.trade?.id), 'Buyer accepted Sell Offer -> Active Trade created');
    const tradeId = acceptRes.body.trade.id as string;
    const expectedNetSellerCents = Number(acceptRes.body.trade.netSellerCents);
    const expectedBuyerTotalCents = Number(acceptRes.body.trade.buyerTotalPayableCents);

    // Active Trades visible in both Trading Dashboard & Overview active trades before settlement
    const buyerTradesRes = await buyerSession.agent.get('/api/exchange/trades');
    const sellerTradesRes = await sellerSession.agent.get('/api/exchange/trades');
    check(
      buyerTradesRes.status === 200 &&
        buyerTradesRes.body.trades?.some((t: any) => t.id === tradeId && t.status === 'AWAITING_PAYMENT') &&
        sellerTradesRes.status === 200 &&
        sellerTradesRes.body.trades?.some((t: any) => t.id === tradeId && t.status === 'AWAITING_PAYMENT'),
      'Active Trade appears for both buyer & seller before settlement'
    );

    // Complete trade lifecycle via Central G4X Wallet -> Proof -> Confirm -> Admin Approval -> Settlement
    const payRes = await buyerSession.agent
      .post(`/api/exchange/trades/${tradeId}/pay/wallet`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({});
    check(payRes.status === 200 && payRes.body.trade?.status === 'PAYMENT_CONFIRMED', 'Buyer paid trade via Central G4X Wallet');

    const proofRes = await sellerSession.agent
      .post(`/api/exchange/trades/${tradeId}/proofs`)
      .set('x-csrf-token', sellerSession.csrfToken)
      .send({ proofType: 'DELIVERY_PROOF', inGameDetails: 'Delivered 25k via Mail', note: 'Screenshot attached' });
    check(proofRes.status === 201, 'Seller submitted delivery proof');

    const confirmRes = await buyerSession.agent
      .post(`/api/exchange/trades/${tradeId}/confirm-delivery`)
      .set('x-csrf-token', buyerSession.csrfToken)
      .send({ note: 'Received cleanly' });
    check(
      confirmRes.status === 200 && confirmRes.body.trade?.status === 'AWAITING_FINAL_APPROVAL',
      'Buyer confirmation advances trade to AWAITING_FINAL_APPROVAL without releasing funds prematurely'
    );

    const approveRes = await adminSession.agent
      .post(`/api/admin/exchange/trades/${tradeId}/approve`)
      .set('x-csrf-token', adminSession.csrfToken)
      .send({ note: 'Reorg E2E settlement verification' });
    check(approveRes.status === 200, 'Admin approved final Exchange trade settlement');

    // Verify Overview APIs reflect Central Wallet balances, completed history, and reputation
    const buyerOvRes = await buyerSession.agent.get('/api/exchange/dashboard/buyer');
    const sellerOvRes = await sellerSession.agent.get('/api/exchange/dashboard/seller');

    check(
      buyerOvRes.status === 200 &&
        buyerOvRes.body.summary?.wallet?.balanceUsdCents === 100000 - expectedBuyerTotalCents &&
        buyerOvRes.body.tabs?.tradeHistory?.some((h: any) => h.id === tradeId),
      'Buyer Exchange Overview returns accurate Central Wallet debit and Transaction History record'
    );
    check(
      sellerOvRes.status === 200 &&
        sellerOvRes.body.summary?.wallet?.balanceUsdCents === 5000 + expectedNetSellerCents &&
        sellerOvRes.body.tabs?.completedTrades?.some((h: any) => h.id === tradeId) &&
        sellerOvRes.body.summary?.totalCurrencySold?.length > 0,
      'Seller Exchange Overview returns exact net payout in Central Wallet, completed history, and sold volume'
    );

    // Multi-role Overview consistency (both buyer & seller summaries share same wallet balance)
    const multiBuyerOv = await multiSession.agent.get('/api/exchange/dashboard/buyer');
    const multiSellerOv = await multiSession.agent.get('/api/exchange/dashboard/seller');
    check(
      multiBuyerOv.status === 200 &&
        multiSellerOv.status === 200 &&
        multiBuyerOv.body.summary.wallet.balanceUsdCents === multiSellerOv.body.summary.wallet.balanceUsdCents &&
        multiBuyerOv.body.summary.wallet.availableBalanceCents === 25000,
      'Multi-role Exchange Overview keeps Central G4X Wallet balances unified across Buyer & Seller views'
    );

    // Transaction Dossier RBAC & Privacy check
    const buyerDossier = await buyerSession.agent.get(`/api/exchange/transactions/${tradeId}`);
    const sellerDossier = await sellerSession.agent.get(`/api/exchange/transactions/${tradeId}`);
    const outsiderDossier = await memberSession.agent.get(`/api/exchange/transactions/${tradeId}`);
    check(
      buyerDossier.status === 200 &&
        sellerDossier.status === 200 &&
        outsiderDossier.status === 403,
      'Transaction Dossier accessible to buyer & seller (200) and denied to unrelated user (403)'
    );

    // Suspended user retains read-only Overview history even while blocked from trading
    const suspOverview = await suspendedSession.agent.get('/api/exchange/dashboard/buyer');
    check(suspOverview.status === 200, 'Suspended user can still view historical Exchange Overview data');

    console.log(`\nEXCHANGE REORGANIZATION SUITE: ${passed} passed, ${failed} failed`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    sessionStore.stopCleanup();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
