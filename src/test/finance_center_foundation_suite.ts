/**
 * src/test/finance_center_foundation_suite.ts
 *
 * TASK-004.1 Verification Suite:
 *  - Authoritative Owner-only access to GET /api/owner/finance-center/overview
 *  - Non-owner (admin, manager, member) and unauthenticated denials (401/403)
 *  - Multi-role Owner access and live Owner role revocation
 *  - Cache-Control: no-store header enforcement
 *  - Zero-mutation read-only invariant
 *  - Non-overlapping USD / Toman / USDT / Clearing / Liability separation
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

  return { agent, sid };
}

async function seedTestUsersAndFinancialData() {
  const ownerId = process.env.OWNER_DISCORD_ID || '999999999999990001';
  const adminId = '999999999999990011';
  const managerId = '999999999999990012';
  const memberId = '999999999999990013';

  const users = [
    { discordId: ownerId, username: 'OwnerUser', roleKeys: ['admin', 'owner'] },
    { discordId: adminId, username: 'AdminUser', roleKeys: ['admin'] },
    { discordId: managerId, username: 'ManagerUser', roleKeys: ['manager'] },
    { discordId: memberId, username: 'BoosterUser', roleKeys: ['booster'] },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { discordId: u.discordId },
      create: {
        discordId: u.discordId,
        username: u.username,
        isActive: true,
      },
      update: {
        username: u.username,
        isActive: true,
      },
    });
    await prisma.userRole.deleteMany({ where: { userId: u.discordId } });
    await prisma.userRole.createMany({
      data: u.roleKeys.map((roleKey) => ({ userId: u.discordId, roleKey })),
    });
  }

  await ensureDefaultFinancialAccounts();

  // Populate non-zero operating USD, Toman, and clearing balances to verify exclusion
  await prisma.financialAccount.updateMany({
    where: { accountRef: 'g4x_direct' },
    data: { availableBalance: BigInt(125000), reservedBalance: BigInt(5000), currentBalance: BigInt(130000) },
  });
  await prisma.financialAccount.updateMany({
    where: { accountRef: 'wallet_usd_treasury' },
    data: { availableBalance: BigInt(50000), reservedBalance: BigInt(0), currentBalance: BigInt(50000) },
  });
  await prisma.financialAccount.updateMany({
    where: { accountRef: 'wallet_toman_main' },
    data: { availableBalance: BigInt(25000000), reservedBalance: BigInt(0), currentBalance: BigInt(25000000) },
  });
  await prisma.financialAccount.updateMany({
    where: { accountRef: 'clearing_adjustment_usd' },
    data: { availableBalance: BigInt(999900), reservedBalance: BigInt(0), currentBalance: BigInt(999900) },
  });
  await prisma.financialAccount.updateMany({
    where: { accountRef: 'clearing_adjustment_irr' },
    data: { availableBalance: BigInt(88888888), reservedBalance: BigInt(0), currentBalance: BigInt(88888888) },
  });

  // Separate site treasury config (USDT & IRT)
  await prisma.systemFinancialConfig.upsert({
    where: { key: 'site_treasury_usdt' },
    create: { key: 'site_treasury_usdt', value: '450.25' },
    update: { value: '450.25' },
  });
  await prisma.systemFinancialConfig.upsert({
    where: { key: 'site_treasury_irt' },
    create: { key: 'site_treasury_irt', value: '12000000' },
    update: { value: '12000000' },
  });

  // User WalletV2 liability (must stay separate from platform assets)
  await prisma.walletV2.upsert({
    where: { userId: memberId },
    create: {
      userId: memberId,
      availableCents: 35000,
      reservedCents: 10000,
      pendingEarningsCents: 5000,
    },
    update: {
      availableCents: 35000,
      reservedCents: 10000,
      pendingEarningsCents: 5000,
    },
  });

  return { ownerId, adminId, managerId, memberId };
}

async function run() {
  const { ownerId, adminId, managerId, memberId } = await seedTestUsersAndFinancialData();

  // 1. Unauthenticated request -> 401
  const unauthRes = await request(app).get('/api/owner/finance-center/overview');
  assert.equal(unauthRes.status, 401, 'Unauthenticated request must return 401');

  // 2. Non-owner Admin, Manager, Member -> 403
  for (const [label, uid] of [
    ['admin', adminId],
    ['manager', managerId],
    ['member', memberId],
  ] as const) {
    const { agent } = await createAuthenticatedAgent(uid);
    const res = await agent.get('/api/owner/finance-center/overview');
    assert.equal(res.status, 403, `${label} must be denied with 403`);
  }

  // 3. Authoritative multi-role Owner -> 200 + no-store + zero-mutation + non-overlapping totals
  const beforeAccounts = await prisma.financialAccount.count();
  const beforeTxs = await prisma.financialTransaction.count();
  const beforeConfigs = await prisma.systemFinancialConfig.count();
  const beforeWalletsV2 = await prisma.walletV2.count();

  const { agent: ownerAgent } = await createAuthenticatedAgent(ownerId);
  const ownerRes = await ownerAgent.get('/api/owner/finance-center/overview');
  assert.equal(ownerRes.status, 200, 'Authoritative owner must receive 200');
  assert.ok(
    String(ownerRes.headers['cache-control'] || '').includes('no-store'),
    'Overview response must include Cache-Control: no-store'
  );

  const afterAccounts = await prisma.financialAccount.count();
  const afterTxs = await prisma.financialTransaction.count();
  const afterConfigs = await prisma.systemFinancialConfig.count();
  const afterWalletsV2 = await prisma.walletV2.count();
  assert.equal(afterAccounts, beforeAccounts, 'Overview GET must not create FinancialAccount rows');
  assert.equal(afterTxs, beforeTxs, 'Overview GET must not create FinancialTransaction rows');
  assert.equal(afterConfigs, beforeConfigs, 'Overview GET must not mutate SystemFinancialConfig rows');
  assert.equal(afterWalletsV2, beforeWalletsV2, 'Overview GET must not mutate WalletV2 rows');

  const body = ownerRes.body;
  assert.equal(body.success, true);
  assert.equal(body.ownerId, ownerId);

  // Clearing accounts must be excluded from operating USD and operating Toman
  assert.equal(body.summary.operatingUsd.totalCents, 180000, 'Operating USD must exclude clearing_adjustment_usd (130000 + 50000 = 180000)');
  assert.equal(body.summary.operatingToman.totalToman, 25000000, 'Operating Toman must exclude clearing_adjustment_irr');
  assert.equal(body.summary.clearing.usdCents, 999900, 'Clearing USD must be reported separately');
  assert.equal(body.summary.clearing.toman, 88888888, 'Clearing Toman must be reported separately');

  // USDT and Site IRT must remain separate from USD and Toman FinancialAccounts
  assert.equal(body.summary.treasury.siteUsdt, 450.25);
  assert.equal(body.summary.treasury.siteIrt, 12000000);

  // User WalletV2 liabilities must remain separate from platform assets
  assert.equal(body.summary.liabilities.walletV2AvailableCents, 35000);
  assert.equal(body.summary.liabilities.walletV2ReservedCents, 10000);
  assert.equal(body.summary.liabilities.walletV2PendingEarningsCents, 5000);

  // Net profit must explicitly report unavailable
  assert.equal(body.summary.netProfit.available, false);
  assert.ok(body.summary.netProfit.reason.length > 10);

  // Dynamic account groups check
  assert.ok(
    body.accountGroups.platformAccounts.some((a: any) => a.code === 'g4x_direct'),
    'Platform accounts list should include g4x_direct'
  );
  assert.ok(
    !body.accountGroups.internalUsdAccounts.some((a: any) => a.code === 'clearing_adjustment_usd'),
    'Internal USD accounts list must exclude clearing_adjustment_usd'
  );

  // 4. Live Owner role revocation -> immediate 403
  await prisma.userRole.deleteMany({
    where: { userId: ownerId, roleKey: 'owner' },
  });
  const revokedRes = await ownerAgent.get('/api/owner/finance-center/overview');
  assert.equal(revokedRes.status, 403, 'Revoking owner role must immediately return 403');

  // Restore owner role cleanly
  await prisma.userRole.create({
    data: { userId: ownerId, roleKey: 'owner' },
  });

  console.log('✅ finance_center_foundation_suite passed all backend assertions!');
}

run()
  .catch((err) => {
    console.error('❌ finance_center_foundation_suite failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
