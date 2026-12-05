/**
 * src/test/finance_center_final_suite.ts
 *
 * TASK-004.4 Final Finance Center Backend Integration, Integrity & Security Suite:
 *  - Read-only Financial Integrity Inspection (/api/owner/finance-center/integrity & alias)
 *  - Owner-only RBAC, 401/403, no-store cache headers, role revocation
 *  - Honest statuses (NOT_CHECKED when 0 journal entries, UNAVAILABLE for external sync)
 *  - Zero mutation during integrity inspection
 *  - Full integrated lifecycle: Create Account -> Money In -> Money Out -> Balance Correction
 *    -> Same-Currency Transfer -> Cross-Currency Transfer -> Consolidated Transactions & CSV
 *    -> Payments Summary -> Re-inspect Integrity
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

async function seedUsers() {
  const ownerId = process.env.OWNER_DISCORD_ID || '999999999999990001';
  const adminId = '999999999999990041';
  const managerId = '999999999999990042';
  const boosterId = '999999999999990043';

  const users = [
    { discordId: ownerId, username: 'OwnerFinalTest', roleKeys: ['admin', 'owner'] },
    { discordId: adminId, username: 'AdminFinalTest', roleKeys: ['admin'] },
    { discordId: managerId, username: 'ManagerFinalTest', roleKeys: ['manager'] },
    { discordId: boosterId, username: 'BoosterFinalTest', roleKeys: ['booster'] },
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

  return { ownerId, adminId, managerId, boosterId };
}

async function main() {
  console.log('=== STARTING TASK-004.4 FINANCE CENTER FINAL BACKEND SUITE ===');
  const { ownerId, adminId, managerId, boosterId } = await seedUsers();

  const ownerSession = await createAuthenticatedAgent(ownerId);
  const adminSession = await createAuthenticatedAgent(adminId);
  const managerSession = await createAuthenticatedAgent(managerId);
  const boosterSession = await createAuthenticatedAgent(boosterId);

  // 1. Integrity endpoint RBAC & Cache-Control
  const unauthRes = await request(app).get('/api/owner/finance-center/integrity');
  assert.equal(unauthRes.status, 401, 'Unauthenticated integrity request must return 401');

  for (const [label, sess] of [
    ['admin', adminSession],
    ['manager', managerSession],
    ['booster', boosterSession],
  ] as const) {
    const res = await sess.agent.get('/api/owner/finance-center/integrity');
    assert.equal(res.status, 403, `Non-owner (${label}) must receive 403 on integrity endpoint`);
  }

  const beforeAccounts = await prisma.financialAccount.findMany({
    select: { id: true, currentBalance: true, availableBalance: true, reservedBalance: true },
    orderBy: { id: 'asc' },
  });

  const integrityRes = await ownerSession.agent.get('/api/owner/finance-center/integrity');
  assert.equal(integrityRes.status, 200, 'Owner must receive 200 on integrity endpoint');
  assert.match(
    String(integrityRes.headers['cache-control'] || ''),
    /no-store/i,
    'Integrity response must include Cache-Control: no-store'
  );
  assert.equal(integrityRes.body.readOnly, true);
  assert.ok(Array.isArray(integrityRes.body.checks));

  const checkById = new Map<string, any>(
    integrityRes.body.checks.map((c: any) => [c.id, c])
  );
  assert.equal(
    checkById.get('double_entry_trial_balance')?.status,
    'NOT_CHECKED',
    'Trial balance must report NOT_CHECKED when 0 posted journal entries exist'
  );
  assert.equal(
    checkById.get('external_settlement_sync')?.status,
    'UNAVAILABLE',
    'External bank/on-chain sync must report UNAVAILABLE'
  );
  assert.equal(
    checkById.get('safety_feature_flags')?.status,
    'PASSED',
    'Safety feature flags must report PASSED when live payout/collection flags are false'
  );

  const aliasIntegrityRes = await ownerSession.agent.get('/owner/finance-center/integrity');
  assert.equal(aliasIntegrityRes.status, 200, 'Owner alias /owner/finance-center/integrity must return 200');

  const afterAccounts = await prisma.financialAccount.findMany({
    select: { id: true, currentBalance: true, availableBalance: true, reservedBalance: true },
    orderBy: { id: 'asc' },
  });
  assert.deepEqual(
    afterAccounts,
    beforeAccounts,
    'Integrity inspection must not mutate any account rows or balances'
  );
  console.log('✅ [PASS] 1. Integrity RBAC, no-store, honest statuses, and zero-mutation verified');

  // 2. Integrated End-to-End Lifecycle
  const createUsdA = await ownerSession.agent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      name: 'Final E2E USD Primary',
      category: 'INTERNAL',
      accountType: 'USD_WALLET',
      currency: 'USD',
      openingBalance: 10000,
    });
  assert.equal(createUsdA.status, 201, `Create USD A failed: ${JSON.stringify(createUsdA.body)}`);
  const usdAId = createUsdA.body.account.id as string;

  const createUsdB = await ownerSession.agent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      name: 'Final E2E USD Reserve',
      category: 'INTERNAL',
      accountType: 'USD_WALLET',
      currency: 'USD',
      openingBalance: 0,
    });
  assert.equal(createUsdB.status, 201);
  const usdBId = createUsdB.body.account.id as string;

  const createIrr = await ownerSession.agent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      name: 'Final E2E Toman Bank',
      category: 'INTERNAL',
      accountType: 'BANK_ACCOUNT',
      currency: 'IRR',
      openingBalance: 1000000,
    });
  assert.equal(createIrr.status, 201);
  const irrId = createIrr.body.account.id as string;

  const moneyInRes = await ownerSession.agent
    .post(`/api/owner/finance-center/accounts/${usdAId}/adjustments`)
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      adjustmentType: 'CREDIT',
      amount: 5000,
      reason: '=SUM(50) Final E2E Money In',
    });
  assert.equal(moneyInRes.status, 201);

  const moneyOutRes = await ownerSession.agent
    .post(`/api/owner/finance-center/accounts/${usdAId}/adjustments`)
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      adjustmentType: 'DEBIT',
      amount: 2000,
      reason: 'Final E2E Money Out',
    });
  assert.equal(moneyOutRes.status, 201);

  const correctRes = await ownerSession.agent
    .post(`/api/owner/finance-center/accounts/${usdAId}/correct-balance`)
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      observedBalanceMinor: 14000,
      expectedRecordedBalanceMinor: 13000,
      reason: '=SUM(140) Final E2E Correction',
    });
  assert.equal(correctRes.status, 201);

  const sameCurrencyTransferRes = await ownerSession.agent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      sourceAccountId: usdAId,
      destinationAccountId: usdBId,
      sourceAmount: 4000,
      description: 'Final E2E same-currency transfer',
      idempotencyKey: `final-e2e-same-${Date.now()}`,
    });
  assert.equal(sameCurrencyTransferRes.status, 201);

  const fxTransferRes = await ownerSession.agent
    .post('/api/owner/finance-center/transfers')
    .set('x-csrf-token', ownerSession.csrfToken)
    .send({
      sourceAccountId: usdBId,
      destinationAccountId: irrId,
      sourceAmount: 1000,
      description: 'Final E2E cross-currency transfer',
      idempotencyKey: `final-e2e-fx-${Date.now()}`,
    });
  assert.equal(fxTransferRes.status, 201);

  const txRes = await ownerSession.agent.get('/api/owner/finance-center/transactions?limit=50');
  assert.equal(txRes.status, 200);
  assert.ok(Array.isArray(txRes.body.transactions) && txRes.body.transactions.length >= 4);

  const csvRes = await ownerSession.agent.get('/api/owner/finance-center/transactions/export-csv');
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes("'=SUM(50)"), 'CSV export must neutralize formula injection');

  const paymentsRes = await ownerSession.agent.get('/api/owner/finance-center/payments-summary');
  assert.equal(paymentsRes.status, 200);
  assert.equal(paymentsRes.body.success, true);

  const integrityAfterRes = await ownerSession.agent.get('/api/owner/finance-center/integrity');
  assert.equal(integrityAfterRes.status, 200);
  const afterMap = new Map<string, any>(
    integrityAfterRes.body.checks.map((c: any) => [c.id, c])
  );
  assert.equal(afterMap.get('account_balance_consistency')?.status, 'PASSED');
  assert.equal(afterMap.get('internal_transfer_consistency')?.status, 'PASSED');
  assert.equal(afterMap.get('double_entry_trial_balance')?.status, 'NOT_CHECKED');
  assert.equal(afterMap.get('external_settlement_sync')?.status, 'UNAVAILABLE');
  console.log('✅ [PASS] 2. Integrated E2E lifecycle + CSV protection + post-lifecycle integrity verified');

  // 3. Owner Role Revocation
  await prisma.userRole.deleteMany({ where: { userId: ownerId, roleKey: 'owner' } });
  const revokedRes = await ownerSession.agent.get('/api/owner/finance-center/integrity');
  assert.equal(revokedRes.status, 403, 'Revoked owner must immediately get 403 on integrity endpoint');
  console.log('✅ [PASS] 3. Live Owner role revocation immediately blocks integrity endpoint');

  console.log('=== TASK-004.4 FINANCE CENTER FINAL BACKEND SUITE PASSED ===');
}

main()
  .catch((err) => {
    console.error('TEST SUITE FAILED:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
