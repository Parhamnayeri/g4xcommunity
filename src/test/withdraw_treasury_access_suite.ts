/**
 * src/test/withdraw_treasury_access_suite.ts
 *
 * Security & Regression Suite for TASK-002:
 * Restrict Site Treasury & Financial Revenue Visibility to Owner Only.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import prisma from '../database/db';
import { app, sessionStore } from '../web/server';
import { resolveDatabaseOwner } from '../web/ownerGate';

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

  return { agent, sid, csrfToken: initRes.body?.csrfToken as string };
}

const SENSITIVE_TREASURY_KEYS = [
  'siteTreasury',
  'siteOrderRevenueUsd',
  'siteOrderRevenueCents',
  'siteGrossVolumeUsd',
  'siteGrossVolumeCents',
  'siteUsdtBalance',
  'siteIrtBalance',
  'settlementNeeded',
];

function assertNoSensitiveTreasuryFields(body: unknown, label: string) {
  const serialized = JSON.stringify(body);
  for (const key of SENSITIVE_TREASURY_KEYS) {
    assert.ok(
      !serialized.includes(key),
      `${label}: Response must NOT contain sensitive treasury field '${key}'`
    );
  }
  assert.strictEqual(
    (body as any).siteTreasury,
    undefined,
    `${label}: siteTreasury property must be omitted`
  );
}

function assertPersonalWithdrawalFieldsPresent(body: any, label: string) {
  assert.strictEqual(body.success, true, `${label}: success must be true`);
  assert.ok(body.wallet && typeof body.wallet.availableCents === 'number', `${label}: wallet must be present`);
  assert.ok(typeof body.wallet.pendingEarningsCents === 'number', `${label}: pendingEarningsCents must be present`);
  assert.ok(typeof body.wallet.reservedCents === 'number', `${label}: reservedCents must be present`);
  assert.ok(body.policy && typeof body.policy.usdtBep20FeeCents === 'number', `${label}: policy must be present`);
  assert.ok('payoutPreference' in body, `${label}: payoutPreference key must be present`);
}

async function runWithdrawTreasuryAccessSuite() {
  console.log('\n================================================================');
  console.log('  TASK-002: SITE TREASURY OWNER-ONLY ACCESS SECURITY SUITE');
  console.log('================================================================\n');

  const ts = Date.now();
  const nonOwnerRoles = ['admin', 'manager', 'staff', 'booster', 'pilot', 'advertiser', 'exchanger', 'customer', 'member'];
  const createdUserIds: string[] = [];
  const ownerTestId = `treasury_owner_${ts}`;
  const multiOwnerId = `treasury_multi_owner_${ts}`;
  const multiNonOwnerId = `treasury_multi_nonowner_${ts}`;
  const revocableOwnerId = `treasury_revocable_${ts}`;

  const existingTreasuryUsdt = await prisma.systemFinancialConfig.findUnique({ where: { key: 'site_treasury_usdt' } });

  try {
    // Ensure roles exist
    for (const r of ['owner', ...nonOwnerRoles]) {
      await prisma.role.upsert({
        where: { roleKey: r },
        update: {},
        create: { roleKey: r, name: `${r.toUpperCase()} Role` },
      });
    }

    // Create single-role Owner & multi-role Owner
    await prisma.user.create({
      data: {
        discordId: ownerTestId,
        username: `t_owner_${ts}`,
        isActive: true,
        userRoles: { create: [{ roleKey: 'owner' }] },
      },
    });
    createdUserIds.push(ownerTestId);

    await prisma.user.create({
      data: {
        discordId: multiOwnerId,
        username: `t_multi_owner_${ts}`,
        isActive: true,
        userRoles: { create: [{ roleKey: 'owner' }, { roleKey: 'booster' }] },
      },
    });
    createdUserIds.push(multiOwnerId);

    await prisma.user.create({
      data: {
        discordId: multiNonOwnerId,
        username: `t_multi_nonowner_${ts}`,
        isActive: true,
        userRoles: {
          create: [
            { roleKey: 'admin' },
            { roleKey: 'manager' },
            { roleKey: 'staff' },
            { roleKey: 'booster' },
          ],
        },
      },
    });
    createdUserIds.push(multiNonOwnerId);

    await prisma.user.create({
      data: {
        discordId: revocableOwnerId,
        username: `t_revocable_${ts}`,
        isActive: true,
        userRoles: { create: [{ roleKey: 'owner' }, { roleKey: 'booster' }] },
      },
    });
    createdUserIds.push(revocableOwnerId);

    const roleUsers: Record<string, string> = {};
    for (const role of nonOwnerRoles) {
      const id = `treasury_${role}_${ts}`;
      await prisma.user.create({
        data: {
          discordId: id,
          username: `t_${role}_${ts}`,
          isActive: true,
          userRoles: { create: [{ roleKey: role }] },
        },
      });
      roleUsers[role] = id;
      createdUserIds.push(id);
    }

    // 1. Unauthenticated requests rejected (401)
    for (const ep of [
      { method: 'get' as const, url: '/api/withdrawals/overview' },
      { method: 'get' as const, url: '/withdrawals/overview' },
      { method: 'get' as const, url: '/api/owner/treasury' },
      { method: 'get' as const, url: '/owner/treasury' },
      { method: 'post' as const, url: '/api/owner/treasury/adjust' },
      { method: 'post' as const, url: '/owner/treasury/adjust' },
    ]) {
      const r = await (request(app)[ep.method](ep.url) as any);
      assert.strictEqual(r.status, 401, `Unauthenticated ${ep.method.toUpperCase()} ${ep.url} must return 401`);
    }
    console.log('✅ [PASS] Unauthenticated treasury and withdrawal overview requests rejected (401)');

    // 2. Owner receives complete treasury data + no-store headers + personal wallet fields
    const ownerClient = await createAuthenticatedAgent(ownerTestId);
    for (const url of ['/api/withdrawals/overview', '/withdrawals/overview']) {
      const res = await ownerClient.agent.get(url);
      assert.strictEqual(res.status, 200, `Owner GET ${url} must return 200`);
      assert.ok(
        String(res.headers['cache-control'] || '').includes('no-store'),
        `GET ${url} must include Cache-Control: no-store`
      );
      assertPersonalWithdrawalFieldsPresent(res.body, `Owner ${url}`);
      assert.ok(res.body.siteTreasury, `Owner ${url} must receive siteTreasury`);
      assert.strictEqual(res.body.siteTreasury.isOwner, true);
      assert.ok('siteOrderRevenueUsd' in res.body.siteTreasury);
      assert.ok('siteOrderRevenueCents' in res.body.siteTreasury);
      assert.ok('siteGrossVolumeUsd' in res.body.siteTreasury);
      assert.ok('siteGrossVolumeCents' in res.body.siteTreasury);
      assert.ok('siteUsdtBalance' in res.body.siteTreasury);
      assert.ok('siteIrtBalance' in res.body.siteTreasury);
      assert.ok('settlementNeeded' in res.body.siteTreasury);
    }
    console.log('✅ [PASS] Owner receives complete siteTreasury data and no-store headers');

    // 3. Multi-role user WITH owner receives siteTreasury
    const multiOwnerClient = await createAuthenticatedAgent(multiOwnerId);
    const multiOwnerRes = await multiOwnerClient.agent.get('/api/withdrawals/overview');
    assert.strictEqual(multiOwnerRes.status, 200);
    assert.ok(multiOwnerRes.body.siteTreasury, 'Multi-role user with owner role must receive siteTreasury');
    assertPersonalWithdrawalFieldsPresent(multiOwnerRes.body, 'Multi-role Owner');
    console.log('✅ [PASS] Multi-role user with owner role receives siteTreasury');

    // 4. All non-owner single roles AND multi-role non-owner denied siteTreasury & denied /owner/treasury*
    const nonOwnerChecks: Array<{ label: string; userId: string }> = [
      ...nonOwnerRoles.map((r) => ({ label: `role=${r}`, userId: roleUsers[r] })),
      { label: 'multi-role non-owner (admin+manager+staff+booster)', userId: multiNonOwnerId },
    ];

    for (const { label, userId } of nonOwnerChecks) {
      const client = await createAuthenticatedAgent(userId);
      for (const url of ['/api/withdrawals/overview', '/withdrawals/overview']) {
        const res = await client.agent.get(url);
        assert.strictEqual(res.status, 200, `${label} ${url} must still return 200 for personal withdrawal overview`);
        assertPersonalWithdrawalFieldsPresent(res.body, `${label} ${url}`);
        assertNoSensitiveTreasuryFields(res.body, `${label} ${url}`);
      }

      for (const treasuryGetUrl of ['/api/owner/treasury', '/owner/treasury']) {
        const tRes = await client.agent.get(treasuryGetUrl);
        assert.strictEqual(tRes.status, 403, `${label} GET ${treasuryGetUrl} must return 403`);
      }

      for (const treasuryPostUrl of ['/api/owner/treasury/adjust', '/owner/treasury/adjust']) {
        const aRes = await client.agent
          .post(treasuryPostUrl)
          .set('x-csrf-token', client.csrfToken)
          .send({ currency: 'USDT', action: 'DEPOSIT', amount: 10, description: 'Unauthorized test' });
        assert.strictEqual(aRes.status, 403, `${label} POST ${treasuryPostUrl} must return 403`);
      }
    }
    console.log('✅ [PASS] Admin, Manager, Staff, Booster, Pilot, Advertiser, Exchanger, Customer, Member & multi-role non-owner receive zero treasury data and 403 on /owner/treasury*');

    // 5. Owner role revocation immediately revokes treasury access on existing session
    const revocableClient = await createAuthenticatedAgent(revocableOwnerId);
    const beforeRevoke = await revocableClient.agent.get('/api/withdrawals/overview');
    assert.strictEqual(beforeRevoke.status, 200);
    assert.ok(beforeRevoke.body.siteTreasury, 'Revocable owner initially receives siteTreasury');

    await prisma.userRole.deleteMany({ where: { userId: revocableOwnerId, roleKey: 'owner' } });

    const afterRevoke = await revocableClient.agent.get('/api/withdrawals/overview');
    assert.strictEqual(afterRevoke.status, 200);
    assertPersonalWithdrawalFieldsPresent(afterRevoke.body, 'Revoked owner');
    assertNoSensitiveTreasuryFields(afterRevoke.body, 'Revoked owner');
    console.log('✅ [PASS] Owner role revocation immediately removes siteTreasury from subsequent responses');

    // 6. Authoritative Owner treasury management endpoints remain operational
    // Clean temporary owner roles first if testing resolveDatabaseOwner against existing DB state
    await prisma.userRole.deleteMany({
      where: { userId: { in: [ownerTestId, multiOwnerId, revocableOwnerId] }, roleKey: 'owner' },
    });
    const resolved = await resolveDatabaseOwner(prisma);
    if (resolved.owner) {
      const authOwnerClient = await createAuthenticatedAgent(resolved.owner.discordId);
      const getT = await authOwnerClient.agent.get('/api/owner/treasury');
      assert.strictEqual(getT.status, 200, 'Authoritative owner GET /api/owner/treasury must return 200');
      assert.ok(String(getT.headers['cache-control'] || '').includes('no-store'));
      assert.ok(getT.body.treasury && 'siteUsdtBalance' in getT.body.treasury);

      const postT = await authOwnerClient.agent
        .post('/api/owner/treasury/adjust')
        .set('x-csrf-token', authOwnerClient.csrfToken)
        .send({ currency: 'USDT', action: 'DEPOSIT', amount: 1, description: 'TASK-002 verification test' });
      assert.strictEqual(postT.status, 200, 'Authoritative owner POST /api/owner/treasury/adjust must return 200');
      console.log('✅ [PASS] Authoritative Owner GET /api/owner/treasury and POST /api/owner/treasury/adjust remain operational');
    } else {
      console.log('⚠️ [NOTE] Skipped /api/owner/treasury live adjustment check because DB has no single authoritative owner configured');
    }

    // 7. Frontend source defense-in-depth & state clearing checks
    const withdrawPageSrc = fs.readFileSync(
      path.join(process.cwd(), 'frontend', 'src', 'pages', 'WithdrawPage.tsx'),
      'utf8'
    );
    const treasuryCardsSrc = fs.readFileSync(
      path.join(process.cwd(), 'frontend', 'src', 'components', 'withdraw', 'SiteTreasuryCards.tsx'),
      'utf8'
    );
    assert.ok(withdrawPageSrc.includes("hasRole('owner')"), 'WithdrawPage must check hasRole("owner")');
    assert.ok(withdrawPageSrc.includes('setTreasury(null)'), 'WithdrawPage must clear treasury state when unauthorized/absent');
    assert.ok(withdrawPageSrc.includes('{isOwner && treasury && ('), 'WithdrawPage must render SiteTreasuryCards only when isOwner && treasury');
    assert.ok(treasuryCardsSrc.includes("hasRole('owner')"), 'SiteTreasuryCards must enforce hasRole("owner")');
    assert.ok(treasuryCardsSrc.includes('if (!isOwner) {\n    return null;\n  }') || treasuryCardsSrc.includes('if (!isOwner)'), 'SiteTreasuryCards must return null for non-owners');
    console.log('✅ [PASS] Frontend WithdrawPage & SiteTreasuryCards enforce Owner-only rendering and clear stale treasury state');

    console.log('\n================================================================');
    console.log('  ALL TASK-002 SITE TREASURY SECURITY TESTS PASSED (100%)');
    console.log('================================================================\n');
  } finally {
    // Restore site_treasury_usdt if modified
    if (existingTreasuryUsdt) {
      await prisma.systemFinancialConfig.update({
        where: { key: 'site_treasury_usdt' },
        data: { value: existingTreasuryUsdt.value },
      }).catch(() => {});
    } else {
      await prisma.systemFinancialConfig.deleteMany({ where: { key: 'site_treasury_usdt' } }).catch(() => {});
    }
    await prisma.auditLog.deleteMany({ where: { reason: 'TASK-002 verification test' } }).catch(() => {});
    await prisma.userRole.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { discordId: { in: createdUserIds } } }).catch(() => {});
  }
}

if (require.main === module) {
  runWithdrawTreasuryAccessSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ TASK-002 TEST SUITE FAILED:', err);
      process.exit(1);
    });
}

export { runWithdrawTreasuryAccessSuite };
