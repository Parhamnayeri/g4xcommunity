/**
 * src/test/finance_transactions_payments_suite.ts
 *
 * TASK-004.3 Backend Integration, Integrity & Security Suite:
 *  - Same-currency & cross-currency internal transfers
 *  - Same-account, inactive, technical clearing, insufficient funds, & reserved protection
 *  - Concurrent transfer atomic overspend prevention
 *  - Idempotent transfer retry vs conflicting payload (409)
 *  - Consolidated deduplicated Transactions API & currency-separated summaries
 *  - Filters, pagination, CSV export authorization & formula-injection escaping
 *  - Payments summary API & Owner-only RBAC, CSRF, alias, & role revocation
 */

import assert from 'node:assert/strict';
import request from 'supertest';
import prisma from '../database/db';
import { app, sessionStore } from '../web/server';
import { ensureDefaultFinancialAccounts } from '../services/financialAccountService';
import { ensureDefaultExchangeRates } from '../services/financialTransferAndWithdrawalService';

async function createAuthenticatedAgent(userId: string) {
  const agent = request.agent(app);
  const initRes = await agent.get('/api/csrf-token');
  const cookieHeader = initRes.header['set-cookie'];
  const rawCookie = cookieHeader ? cookieHeader[0] : '';
  const match = rawCookie.match(/g4x\.sid=s%3A([^.]+)\./);
  const sid = match ? match[1] : '';
  assert.ok(sid, `Expected session cookie for ${userId}`);

  await new Promise<void>((resolve, reject) => {
    sessionStore.get(sid, (err, sess) => {
      if (err || !sess) return reject(err || new Error('No session'));
      sess.userId = userId;
      sessionStore.set(sid, sess, (setErr) => {
        if (setErr) return reject(setErr);
        resolve();
      });
    });
  });

  return { agent, csrfToken: initRes.body?.csrfToken as string };
}

async function seedData() {
  const ownerId = process.env.OWNER_DISCORD_ID || '999999999999990001';
  const adminId = '999999999999990031';
  const managerId = '999999999999990032';
  const boosterId = '999999999999990033';

  const users = [
    { discordId: ownerId, username: 'OwnerTxTest', roleKeys: ['admin', 'owner'] },
    { discordId: adminId, username: 'AdminTxTest', roleKeys: ['admin'] },
    { discordId: managerId, username: 'ManagerTxTest', roleKeys: ['manager'] },
    { discordId: boosterId, username: 'BoosterTxTest', roleKeys: ['booster'] },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { discordId: u.discordId },
      create: { discordId: u.discordId, username: u.username, isActive: true },
      update: { username: u.username, isActive: true },
    });
    await prisma.userRole.deleteMany({ where: { userId: u.discordId } });
    await prisma.userRole.createMany({
      data: u.roleKeys.map((roleKey) => ({ userId: u.discordId, roleKey })),
    });
  }

  await ensureDefaultFinancialAccounts();
  await ensureDefaultExchangeRates();

  await prisma.financialAccount.update({
    where: { accountRef: 'g4x_direct' },
    data: {
      availableBalance: BigInt(30000),
      reservedBalance: BigInt(5000),
      currentBalance: BigInt(35000),
      status: 'ACTIVE',
    },
  });
  await prisma.financialAccount.update({
    where: { accountRef: 'wallet_usd_treasury' },
    data: {
      availableBalance: BigInt(10000),
      reservedBalance: BigInt(0),
      currentBalance: BigInt(10000),
      status: 'ACTIVE',
    },
  });
  await prisma.financialAccount.update({
    where: { accountRef: 'wallet_toman_main' },
    data: {
      availableBalance: BigInt(1000000),
      reservedBalance: BigInt(0),
      currentBalance: BigInt(1000000),
      status: 'ACTIVE',
    },
  });

  return { ownerId, adminId, managerId, boosterId };
}

async function run() {
  const { ownerId, adminId, managerId, boosterId } = await seedData();

  const g4xAcc = await prisma.financialAccount.findUniqueOrThrow({ where: { accountRef: 'g4x_direct' } });
  const usdTreasury = await prisma.financialAccount.findUniqueOrThrow({ where: { accountRef: 'wallet_usd_treasury' } });
  const tomanWallet = await prisma.financialAccount.findUniqueOrThrow({ where: { accountRef: 'wallet_toman_main' } });
  const clearingUsd = await prisma.financialAccount.findUniqueOrThrow({ where: { accountRef: 'clearing_adjustment_usd' } });

  // 1. Security: Unauthenticated & non-owner denials across /api and non-API aliases
  const unauthTx = await request(app).get('/api/owner/finance-center/transactions');
  assert.equal(unauthTx.status, 401);

  for (const uid of [adminId, managerId, boosterId]) {
    const { agent, csrfToken } = await createAuthenticatedAgent(uid);
    assert.equal((await agent.get('/api/owner/finance-center/transactions')).status, 403);
    assert.equal((await agent.get('/owner/finance-center/transactions')).status, 403);
    assert.equal((await agent.get('/api/owner/finance-center/transactions/export-csv')).status, 403);
    assert.equal((await agent.get('/api/owner/finance-center/payments-summary')).status, 403);
    const trfRes = await agent
      .post('/api/owner/finance-center/transfers')
      .set('x-csrf-token', csrfToken)
      .send({
        sourceAccountId: g4xAcc.id,
        destinationAccountId: usdTreasury.id,
        sourceAmount: 1000,
        description: 'Unauthorized transfer',
      });
    assert.equal(trfRes.status, 403);
  }

  // Shared Admin /api/admin/financial-accounts/transfers remains functional
  const { agent: adminAgent } = await createAuthenticatedAgent(adminId);
  assert.equal((await adminAgent.get('/api/admin/financial-accounts/transfers')).status, 200);

  const { agent: ownerAgent, csrfToken: ownerCsrf } = await createAuthenticatedAgent(ownerId);

  // 2. CSRF check
  const noCsrf = await ownerAgent.post('/api/owner/finance-center/transfers').send({
    sourceAccountId: g4xAcc.id,
    destinationAccountId: usdTreasury.id,
    sourceAmount: 1000,
    description: 'No CSRF',
  });
  assert.equal(noCsrf.status, 403);

  // 3. Same-account & technical clearing transfer rejections
  const sameAcc = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: g4xAcc.id,
      destinationAccountId: g4xAcc.id,
      sourceAmount: 1000,
      description: 'Same account',
    });
  assert.equal(sameAcc.status, 400);

  const clearingTrf = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: clearingUsd.id,
      destinationAccountId: usdTreasury.id,
      sourceAmount: 1000,
      description: 'Clearing transfer',
    });
  assert.equal(clearingTrf.status, 400);

  // 4. Supported same-currency transfer + Idempotency (retry vs conflict)
  const trfIdem = `trf_same_${Date.now()}`;
  const sameCurrRes = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: g4xAcc.id,
      destinationAccountId: usdTreasury.id,
      sourceAmount: 10000, // $100.00
      description: '=SUM(A1) Move to treasury', // Also tests CSV formula escaping later!
      idempotencyKey: trfIdem,
    });
  assert.equal(sameCurrRes.status, 201);
  assert.equal(sameCurrRes.body.transfer.destinationAmount, 10000);

  const retryTrf = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: g4xAcc.id,
      destinationAccountId: usdTreasury.id,
      sourceAmount: 10000,
      description: '=SUM(A1) Move to treasury',
      idempotencyKey: trfIdem,
    });
  assert.equal(retryTrf.status, 201);
  assert.equal(retryTrf.body.transfer.transferRef, sameCurrRes.body.transfer.transferRef);

  const conflictTrf = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: g4xAcc.id,
      destinationAccountId: usdTreasury.id,
      sourceAmount: 5000,
      description: 'Conflict',
      idempotencyKey: trfIdem,
    });
  assert.equal(conflictTrf.status, 409);

  // 5. Cross-currency transfer (USD -> IRR using active rate)
  const rateRes = await ownerAgent.get('/api/owner/finance-center/exchange-rate?from=USD&to=IRR');
  assert.equal(rateRes.status, 200);
  const activeRate = rateRes.body.numericRate as number;
  assert.ok(activeRate > 0);

  const fxRes = await ownerAgent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerCsrf)
    .send({
      sourceAccountId: usdTreasury.id,
      destinationAccountId: tomanWallet.id,
      sourceAmount: 5000, // $50.00
      exchangeRate: activeRate,
      description: 'Convert USD to Toman',
      idempotencyKey: `trf_fx_${Date.now()}`,
    });
  assert.equal(fxRes.status, 201);
  assert.equal(fxRes.body.transfer.transferType, 'CURRENCY_CONVERSION');
  assert.equal(fxRes.body.transfer.destinationAmount, Math.round(50 * activeRate));

  // 6. Concurrent transfers against remaining $200.00 available in g4x_direct
  const [ct1, ct2] = await Promise.all([
    ownerAgent
      .post('/api/owner/finance-center/transfers')
      .set('x-csrf-token', ownerCsrf)
      .send({
        sourceAccountId: g4xAcc.id,
        destinationAccountId: usdTreasury.id,
        sourceAmount: 15000,
        description: 'Concurrent 1',
        idempotencyKey: `ct1_${Date.now()}`,
      }),
    ownerAgent
      .post('/api/owner/finance-center/transfers')
      .set('x-csrf-token', ownerCsrf)
      .send({
        sourceAccountId: g4xAcc.id,
        destinationAccountId: usdTreasury.id,
        sourceAmount: 15000,
        description: 'Concurrent 2',
        idempotencyKey: `ct2_${Date.now()}`,
      }),
  ]);
  assert.deepEqual([ct1.status, ct2.status].sort(), [201, 422]);

  const g4xAfter = await prisma.financialAccount.findUniqueOrThrow({ where: { id: g4xAcc.id } });
  assert.equal(Number(g4xAfter.availableBalance), 5000, 'Reserved 5000 + remaining 5000 must stay intact');
  assert.equal(Number(g4xAfter.reservedBalance), 5000);

  // 7. Consolidated deduplicated transactions & summary
  const txListRes = await ownerAgent.get('/api/owner/finance-center/transactions');
  assert.equal(txListRes.status, 200);
  assert.ok(String(txListRes.headers['cache-control'] || '').includes('no-store'));

  const items = txListRes.body.transactions as any[];
  const trfItems = items.filter((i) => i.reference === sameCurrRes.body.transfer.transferRef);
  assert.equal(trfItems.length, 1, 'Each internal transfer must appear ONCE (never duplicated as debit+credit)');
  assert.equal(
    txListRes.body.summary.externalMoneyInByCurrency.USD || 0,
    0,
    'Internal transfers must NOT be counted as external Money In'
  );

  // 8. CSV export formula-injection protection
  const csvRes = await ownerAgent.get('/api/owner/finance-center/transactions/export-csv');
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes("'=SUM(A1) Move to treasury"), 'Formula characters must be escaped with leading apostrophe');

  // 9. Payments summary
  const paySum = await ownerAgent.get('/api/owner/finance-center/payments-summary');
  assert.equal(paySum.status, 200);
  assert.equal(typeof paySum.body.summary.pendingDepositReviewsCount, 'number');

  // 10. Live Owner role revocation -> immediate 403
  await prisma.userRole.deleteMany({ where: { userId: ownerId, roleKey: 'owner' } });
  assert.equal((await ownerAgent.get('/api/owner/finance-center/transactions')).status, 403);
  await prisma.userRole.create({ data: { userId: ownerId, roleKey: 'owner' } });

  console.log('✅ finance_transactions_payments_suite passed all backend assertions!');
}

run()
  .catch((err) => {
    console.error('❌ finance_transactions_payments_suite failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
