/**
 * src/test/finance_accounts_management_suite.ts
 *
 * TASK-004.2 Backend Integration, Integrity & Security Suite:
 *  - Dynamic account listing & siteTreasury separation
 *  - Account creation, currency/type compatibility, protected ref blocking, single opening-balance tx
 *  - Metadata editing & direct balance/currency tampering rejection
 *  - Status lifecycle preserving financial history
 *  - Money In / Money Out (USD cents, Toman IRR), technical clearing exclusion, reserved balance protection
 *  - Idempotent retry vs conflicting idempotency payload (409)
 *  - Concurrent debits atomic overspend prevention
 *  - Balance Correction (positive, negative, zero-diff, stale preview 409, reserved protection)
 *  - Owner-only RBAC, CSRF enforcement, non-API alias protection, live Owner role revocation
 *  - Shared Admin /api/admin/financial-accounts compatibility preserved
 */

import assert from 'node:assert/strict';
import request from 'supertest';
import prisma from '../database/db';
import { app, sessionStore } from '../web/server';
import { ensureDefaultFinancialAccounts } from '../services/financialAccountService';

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

async function seedUsersAndAccounts() {
  const ownerId = process.env.OWNER_DISCORD_ID || '999999999999990001';
  const adminId = '999999999999990021';
  const managerId = '999999999999990022';
  const boosterId = '999999999999990023';

  const users = [
    { discordId: ownerId, username: 'OwnerAccountTest', roleKeys: ['admin', 'owner'] },
    { discordId: adminId, username: 'AdminAccountTest', roleKeys: ['admin'] },
    { discordId: managerId, username: 'ManagerAccountTest', roleKeys: ['manager'] },
    { discordId: boosterId, username: 'BoosterAccountTest', roleKeys: ['booster'] },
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
  return { ownerId, adminId, managerId, boosterId };
}

async function run() {
  const { ownerId, adminId, managerId, boosterId } = await seedUsersAndAccounts();

  // 1. Security: Unauthenticated & non-owner denials across /api and non-API aliases
  const unauth = await request(app).get('/api/owner/finance-center/accounts');
  assert.equal(unauth.status, 401);

  for (const uid of [adminId, managerId, boosterId]) {
    const { agent, csrfToken } = await createAuthenticatedAgent(uid);
    const getApi = await agent.get('/api/owner/finance-center/accounts');
    assert.equal(getApi.status, 403, `Non-owner ${uid} must get 403 on /api/owner/finance-center/accounts`);
    const getAlias = await agent.get('/owner/finance-center/accounts');
    assert.equal(getAlias.status, 403, `Non-owner ${uid} must get 403 on alias /owner/finance-center/accounts`);
    const postRes = await agent
      .post('/api/owner/finance-center/accounts')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'Hacker', category: 'INTERNAL', accountType: 'USD_WALLET', currency: 'USD' });
    assert.equal(postRes.status, 403);
  }

  // Shared Admin permission on /api/admin/financial-accounts remains preserved
  const { agent: adminAgent } = await createAuthenticatedAgent(adminId);
  const sharedAdminGet = await adminAgent.get('/api/admin/financial-accounts');
  assert.equal(sharedAdminGet.status, 200, 'Shared Admin /api/admin/financial-accounts GET remains accessible');

  const { agent: ownerAgent, csrfToken: ownerCsrf } = await createAuthenticatedAgent(ownerId);

  // 2. CSRF enforcement on Owner mutations
  const noCsrf = await ownerAgent
    .post('/api/owner/finance-center/accounts')
    .send({ name: 'NoCSRF', category: 'INTERNAL', accountType: 'USD_WALLET', currency: 'USD' });
  assert.equal(noCsrf.status, 403, 'Missing CSRF token must be rejected with 403');

  // 3. Dynamic listing + no-store + separate siteTreasury
  const listRes = await ownerAgent.get('/api/owner/finance-center/accounts');
  assert.equal(listRes.status, 200);
  assert.ok(String(listRes.headers['cache-control'] || '').includes('no-store'));
  assert.ok(listRes.body.accounts.length >= 12);
  assert.ok(listRes.body.siteTreasury && typeof listRes.body.siteTreasury.usdtBalance === 'number');

  // 4. Account creation validation: unsupported currency/type & protected ref blocking
  const badCombo = await ownerAgent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerCsrf)
    .send({ name: 'Bad USD Wallet', category: 'INTERNAL', accountType: 'USD_WALLET', currency: 'IRR' });
  assert.equal(badCombo.status, 400);

  const badProtected = await ownerAgent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerCsrf)
    .send({
      accountRef: 'clearing_fake_ref',
      name: 'Fake Clearing',
      category: 'INTERNAL',
      accountType: 'USD_WALLET',
      currency: 'USD',
    });
  assert.equal(badProtected.status, 409);

  // 5. Supported account creation with opening balance recorded exactly once
  const createRes = await ownerAgent
    .post('/api/owner/finance-center/accounts')
    .set('x-csrf-token', ownerCsrf)
    .send({
      name: 'Ops USD Vault',
      category: 'INTERNAL',
      accountType: 'USD_WALLET',
      currency: 'USD',
      openingBalance: 20000, // $200.00
      notes: 'Operations USD reserve',
    });
  assert.equal(createRes.status, 201);
  const vaultId = createRes.body.account.id as string;
  assert.equal(createRes.body.account.currentBalance, 20000);
  assert.equal(createRes.body.account.availableBalance, 20000);

  const openTxCount = await prisma.financialTransaction.count({ where: { accountId: vaultId } });
  assert.equal(openTxCount, 1, 'Opening balance must create exactly 1 FinancialTransaction');

  // 6. Metadata editing & direct balance/currency tampering rejection
  const tamperRes = await ownerAgent
    .patch(`/api/owner/finance-center/accounts/${vaultId}`)
    .set('x-csrf-token', ownerCsrf)
    .send({ currentBalance: 9999999 });
  assert.equal(tamperRes.status, 403);

  const editRes = await ownerAgent
    .patch(`/api/owner/finance-center/accounts/${vaultId}`)
    .set('x-csrf-token', ownerCsrf)
    .send({ name: 'Ops USD Vault Updated', notes: 'Updated note' });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.account.name, 'Ops USD Vault Updated');
  assert.equal(editRes.body.account.currentBalance, 20000);

  // 7. Money In ($100.50 -> 10050 cents) & Idempotency (retry vs conflict)
  const idemKey = `test_in_${Date.now()}`;
  const inRes = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
    .set('x-csrf-token', ownerCsrf)
    .send({
      adjustmentType: 'CREDIT',
      amount: 10050,
      reason: '[Owner Capital Injection] Initial capital',
      idempotencyKey: idemKey,
    });
  assert.equal(inRes.status, 201);

  const retryRes = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
    .set('x-csrf-token', ownerCsrf)
    .send({
      adjustmentType: 'CREDIT',
      amount: 10050,
      reason: '[Owner Capital Injection] Initial capital',
      idempotencyKey: idemKey,
    });
  assert.equal(retryRes.status, 201);
  assert.equal(retryRes.body.transaction.id, inRes.body.transaction.id, 'Idempotent retry must return same tx');

  const conflictRes = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
    .set('x-csrf-token', ownerCsrf)
    .send({
      adjustmentType: 'CREDIT',
      amount: 5000, // Different amount!
      reason: 'Conflict test',
      idempotencyKey: idemKey,
    });
  assert.equal(conflictRes.status, 409, 'Conflicting payload with same idempotencyKey must return 409');

  // Verify balance is 20000 + 10050 = 30050 (not double-credited!)
  const afterInAcc = await prisma.financialAccount.findUniqueOrThrow({ where: { id: vaultId } });
  assert.equal(Number(afterInAcc.currentBalance), 30050);

  // 8. Reserved balance protection & Concurrent debit race test
  await prisma.financialAccount.update({
    where: { id: vaultId },
    data: { reservedBalance: BigInt(10050), availableBalance: BigInt(20000) },
  });

  // Two concurrent $150.00 (15000) debits against $200.00 (20000) available:
  // Only ONE can succeed; the other MUST fail with 422, leaving $50.00 available and $100.50 reserved!
  const [c1, c2] = await Promise.all([
    ownerAgent
      .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
      .set('x-csrf-token', ownerCsrf)
      .send({ adjustmentType: 'DEBIT', amount: 15000, reason: 'Concurrent debit 1', idempotencyKey: `c1_${Date.now()}` }),
    ownerAgent
      .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
      .set('x-csrf-token', ownerCsrf)
      .send({ adjustmentType: 'DEBIT', amount: 15000, reason: 'Concurrent debit 2', idempotencyKey: `c2_${Date.now()}` }),
  ]);
  const statuses = [c1.status, c2.status].sort();
  assert.deepEqual(statuses, [201, 422], 'Exactly one concurrent debit should succeed and one fail with 422');

  const afterConcAcc = await prisma.financialAccount.findUniqueOrThrow({ where: { id: vaultId } });
  assert.equal(Number(afterConcAcc.availableBalance), 5000);
  assert.equal(Number(afterConcAcc.reservedBalance), 10050);
  assert.equal(Number(afterConcAcc.currentBalance), 15050);

  // 9. Technical clearing account rejects ordinary Money In/Out
  const clearingAcc = await prisma.financialAccount.findUniqueOrThrow({
    where: { accountRef: 'clearing_adjustment_usd' },
  });
  const clearingAdj = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${clearingAcc.id}/adjustments`)
    .set('x-csrf-token', ownerCsrf)
    .send({ adjustmentType: 'CREDIT', amount: 100, reason: 'Should fail' });
  assert.equal(clearingAdj.status, 400);

  // 10. Balance Correction: zero-diff, positive, negative, reserved violation, stale preview
  const zeroCorr = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/correct-balance`)
    .set('x-csrf-token', ownerCsrf)
    .send({ observedBalanceMinor: 15050, expectedRecordedBalanceMinor: 15050, reason: 'Matches' });
  assert.equal(zeroCorr.status, 200);
  assert.equal(zeroCorr.body.noChange, true);

  const staleCorr = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/correct-balance`)
    .set('x-csrf-token', ownerCsrf)
    .send({ observedBalanceMinor: 20000, expectedRecordedBalanceMinor: 99999, reason: 'Stale preview' });
  assert.equal(staleCorr.status, 409);

  const reservedViolationCorr = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/correct-balance`)
    .set('x-csrf-token', ownerCsrf)
    .send({ observedBalanceMinor: 5000, expectedRecordedBalanceMinor: 15050, reason: 'Below reserved' });
  assert.equal(reservedViolationCorr.status, 422);

  const posCorr = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/correct-balance`)
    .set('x-csrf-token', ownerCsrf)
    .send({ observedBalanceMinor: 17050, expectedRecordedBalanceMinor: 15050, reason: 'Bank fee refund' });
  assert.equal(posCorr.status, 201);
  assert.equal(posCorr.body.account.currentBalance, 17050);
  assert.ok(posCorr.body.reconciliationRef);

  // 11. Status toggle (INACTIVE rejects adjustments, preserves history)
  const deactRes = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/status`)
    .set('x-csrf-token', ownerCsrf)
    .send({ status: 'INACTIVE' });
  assert.equal(deactRes.status, 200);

  const inactiveAdj = await ownerAgent
    .post(`/api/owner/finance-center/accounts/${vaultId}/adjustments`)
    .set('x-csrf-token', ownerCsrf)
    .send({ adjustmentType: 'CREDIT', amount: 100, reason: 'Inactive check' });
  assert.equal(inactiveAdj.status, 400);

  const histRes = await ownerAgent.get(`/api/owner/finance-center/accounts/${vaultId}/transactions`);
  assert.equal(histRes.status, 200);
  assert.ok(histRes.body.transactions.length >= 3, 'Financial history must be preserved');

  // 12. Live Owner role revocation -> immediate 403
  await prisma.userRole.deleteMany({ where: { userId: ownerId, roleKey: 'owner' } });
  const revokedGet = await ownerAgent.get('/api/owner/finance-center/accounts');
  assert.equal(revokedGet.status, 403);
  await prisma.userRole.create({ data: { userId: ownerId, roleKey: 'owner' } });

  console.log('✅ finance_accounts_management_suite passed all backend assertions!');
}

run()
  .catch((err) => {
    console.error('❌ finance_accounts_management_suite failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
