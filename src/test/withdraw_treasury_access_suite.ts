/**
 * src/test/withdraw_treasury_access_suite.ts
 *
 * Security & Regression Suite for TASK-002:
 * Restrict Site Treasury & Financial Revenue Visibility to Owner Only.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import request from 'supertest';
import prisma from '../database/db';
import { app, sessionStore } from '../web/server';
import { resolveDatabaseOwner } from '../web/ownerGate';

interface TreasuryAuthSnapshot {
  userId: string | null;
  isOwner: boolean;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
}

const { TreasuryRequestTracker } = require(
  path.join(process.cwd(), 'frontend', 'src', 'utils', 'treasuryStateGuard')
);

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

async function runBehavioralFrontendTreasuryStateTests() {
  const sampleTreasury = {
    siteOrderRevenueUsd: '250.00',
    siteOrderRevenueCents: 25000,
    siteGrossVolumeUsd: '1000.00',
    siteGrossVolumeCents: 100000,
    siteUsdtBalance: '500.00',
    siteIrtBalance: 10000000,
    settlementNeeded: {
      totalUsd: '50.00',
      totalUsdCents: 5000,
      usdtNeeded: '50.00',
      irtNeeded: 0,
      pendingCount: 1,
    },
    isOwner: true,
  };

  type SampleTreasury = typeof sampleTreasury;

  // Simulated frontend controller mirroring WithdrawPage.tsx state + TreasuryRequestTracker
  let currentAuth: TreasuryAuthSnapshot = { userId: 'owner_A', isOwner: true, status: 'authenticated' };
  const state: { treasury: SampleTreasury | null; error: string | null } = {
    treasury: null,
    error: null,
  };
  const tracker = new TreasuryRequestTracker();

  const simulateAuthChange = (nextAuth: TreasuryAuthSnapshot) => {
    currentAuth = nextAuth;
    tracker.invalidate();
    if (!currentAuth.isOwner || currentAuth.status !== 'authenticated') {
      state.treasury = null;
    }
  };

  const simulateDelayedLoad = async (
    fetcher: () => Promise<{ success: boolean; siteTreasury?: SampleTreasury }>
  ) => {
    const captured = tracker.beginRequest(currentAuth);
    state.error = null;
    try {
      const data = await fetcher();
      if (captured.generation !== tracker.currentGeneration) {
        return 'ignored_stale';
      }
      if (data.success) {
        const resolution = tracker.resolveTreasuryUpdate(captured, currentAuth, data);
        state.treasury = resolution.accept ? (resolution.nextTreasury as SampleTreasury | null) : null;
        return resolution.accept ? 'applied' : 'rejected';
      }
      state.treasury = null;
      state.error = 'failed';
      return 'failed_response';
    } catch {
      state.treasury = null;
      state.error = 'network_error';
      return 'errored';
    }
  };

  // B1: Initial Owner load populates treasury
  const r1 = await simulateDelayedLoad(async () => ({ success: true, siteTreasury: sampleTreasury }));
  assert.strictEqual(r1, 'applied');
  assert.strictEqual(state.treasury?.siteUsdtBalance, '500.00', 'Initial Owner load sets state.treasury');

  // B2: Logout during an in-flight delayed Owner response clears treasury and rejects late response
  let releaseDelayedOwner!: (v: { success: boolean; siteTreasury?: SampleTreasury }) => void;
  const delayedPromise = simulateDelayedLoad(
    () =>
      new Promise((resolve) => {
        releaseDelayedOwner = resolve;
      })
  );
  simulateAuthChange({ userId: null, isOwner: false, status: 'unauthenticated' });
  assert.strictEqual(state.treasury, null, 'Logout immediately clears state.treasury');
  releaseDelayedOwner({ success: true, siteTreasury: sampleTreasury });
  const r2 = await delayedPromise;
  assert.strictEqual(r2, 'ignored_stale', 'Delayed Owner response after logout must be ignored');
  assert.strictEqual(state.treasury, null, 'Delayed Owner response after logout must NOT repopulate state.treasury');

  // B3: Account switch from Owner A to Booster B while Owner A request is in flight
  simulateAuthChange({ userId: 'owner_A', isOwner: true, status: 'authenticated' });
  let releaseOwnerA!: (v: { success: boolean; siteTreasury?: SampleTreasury }) => void;
  const ownerAPromise = simulateDelayedLoad(
    () =>
      new Promise((resolve) => {
        releaseOwnerA = resolve;
      })
  );
  simulateAuthChange({ userId: 'booster_B', isOwner: false, status: 'authenticated' });
  releaseOwnerA({ success: true, siteTreasury: sampleTreasury });
  await ownerAPromise;
  assert.strictEqual(state.treasury, null, 'Account switch to non-owner blocks delayed Owner A treasury payload');

  // B4: Out-of-order responses: Owner A request #1 delayed behind Owner B request #2
  simulateAuthChange({ userId: 'owner_A', isOwner: true, status: 'authenticated' });
  let releaseReq1!: (v: { success: boolean; siteTreasury?: SampleTreasury }) => void;
  const req1 = simulateDelayedLoad(
    () =>
      new Promise((resolve) => {
        releaseReq1 = resolve;
      })
  );
  simulateAuthChange({ userId: 'owner_B', isOwner: true, status: 'authenticated' });
  const ownerBTreasury = { ...sampleTreasury, siteUsdtBalance: '999.00' };
  const req2 = await simulateDelayedLoad(async () => ({ success: true, siteTreasury: ownerBTreasury }));
  assert.strictEqual(req2, 'applied');
  assert.strictEqual((state.treasury as SampleTreasury | null)?.siteUsdtBalance, '999.00');
  releaseReq1({ success: true, siteTreasury: sampleTreasury });
  const req1Result = await req1;
  assert.strictEqual(req1Result, 'ignored_stale');
  assert.strictEqual((state.treasury as SampleTreasury | null)?.siteUsdtBalance, '999.00', 'Stale Owner A response must not overwrite Owner B state');

  // B5: Owner role revocation mid-flight prevents late treasury population
  simulateAuthChange({ userId: 'owner_A', isOwner: true, status: 'authenticated' });
  await simulateDelayedLoad(async () => ({ success: true, siteTreasury: sampleTreasury }));
  assert.ok(state.treasury !== null);
  let releaseBeforeRevoke!: (v: { success: boolean; siteTreasury?: SampleTreasury }) => void;
  const preRevokeReq = simulateDelayedLoad(
    () =>
      new Promise((resolve) => {
        releaseBeforeRevoke = resolve;
      })
  );
  simulateAuthChange({ userId: 'owner_A', isOwner: false, status: 'authenticated' });
  assert.strictEqual(state.treasury, null, 'Role revocation immediately clears state.treasury');
  releaseBeforeRevoke({ success: true, siteTreasury: sampleTreasury });
  await preRevokeReq;
  assert.strictEqual(state.treasury, null, 'Delayed response after role revocation must NOT repopulate state.treasury');

  // B6: Failed overview request clears previously loaded treasuryState
  simulateAuthChange({ userId: 'owner_A', isOwner: true, status: 'authenticated' });
  await simulateDelayedLoad(async () => ({ success: true, siteTreasury: sampleTreasury }));
  assert.ok(state.treasury !== null);
  const failedResult = await simulateDelayedLoad(async () => {
    throw new Error('500 Internal Server Error');
  });
  assert.strictEqual(failedResult, 'errored');
  assert.strictEqual(state.error, 'network_error');
  assert.strictEqual(state.treasury, null, 'Failed overview request must clear previously loaded state.treasury');
}

async function runWithdrawTreasuryAccessSuite() {
  console.log('\n================================================================');
  console.log('  TASK-002: SITE TREASURY OWNER-ONLY ACCESS SECURITY SUITE');
  console.log('================================================================\n');

  const ts = Date.now();
  const nonOwnerRoles = ['admin', 'manager', 'staff', 'booster', 'pilot', 'advertiser', 'exchanger', 'customer', 'member'];
  const createdUserIds: string[] = [];
  const authoritativeOwnerId = process.env.OWNER_DISCORD_ID || '999999999999990001';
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

    // Ensure single authoritative Owner snowflake exists for /api/owner/treasury* verification
    const existingAuthOwner = await prisma.user.findUnique({
      where: { discordId: authoritativeOwnerId },
      include: { userRoles: true },
    });
    if (!existingAuthOwner) {
      await prisma.user.create({
        data: {
          discordId: authoritativeOwnerId,
          username: `auth_owner_${ts}`,
          isActive: true,
          userRoles: { create: [{ roleKey: 'owner' }] },
        },
      });
      createdUserIds.push(authoritativeOwnerId);
    } else if (!existingAuthOwner.userRoles.some((r) => r.roleKey === 'owner')) {
      await prisma.userRole.create({
        data: { userId: authoritativeOwnerId, roleKey: 'owner' },
      });
    }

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
    const ownerClient = await createAuthenticatedAgent(authoritativeOwnerId);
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

    // 6. Authoritative Owner treasury management endpoints remain operational (unconditional on isolated DB)
    const resolved = await resolveDatabaseOwner(prisma);
    assert.ok(resolved.owner, `Expected authoritative owner to resolve in isolated DB (reason=${resolved.reason})`);
    const authOwnerClient = await createAuthenticatedAgent(resolved.owner.discordId);
    const getT = await authOwnerClient.agent.get('/api/owner/treasury');
    assert.strictEqual(getT.status, 200, 'Authoritative owner GET /api/owner/treasury must return 200');
    assert.ok(String(getT.headers['cache-control'] || '').includes('no-store'));
    assert.ok(getT.body.treasury && 'siteUsdtBalance' in getT.body.treasury);
    const initialUsdt = parseFloat(getT.body.treasury.siteUsdtBalance);

    const depositT = await authOwnerClient.agent
      .post('/api/owner/treasury/adjust')
      .set('x-csrf-token', authOwnerClient.csrfToken)
      .send({ currency: 'USDT', action: 'DEPOSIT', amount: 25, description: 'TASK-002.1 deposit verification' });
    assert.strictEqual(depositT.status, 200, 'Authoritative owner DEPOSIT on /api/owner/treasury/adjust must return 200');
    assert.strictEqual(parseFloat(depositT.body.newBalance), initialUsdt + 25);

    const withdrawT = await authOwnerClient.agent
      .post('/api/owner/treasury/adjust')
      .set('x-csrf-token', authOwnerClient.csrfToken)
      .send({ currency: 'USDT', action: 'WITHDRAW', amount: 25, description: 'TASK-002.1 withdraw verification' });
    assert.strictEqual(withdrawT.status, 200, 'Authoritative owner WITHDRAW on /api/owner/treasury/adjust must return 200');
    assert.strictEqual(parseFloat(withdrawT.body.newBalance), initialUsdt);
    console.log('✅ [PASS] Authoritative Owner GET /api/owner/treasury and POST /api/owner/treasury/adjust (DEPOSIT & WITHDRAW) verified');

    // 7. Behavioral frontend regression tests (delayed responses, out-of-order, logout, account switch, role revocation, errors)
    await runBehavioralFrontendTreasuryStateTests();
    console.log('✅ [PASS] Behavioral frontend treasury state guards verified (delayed/out-of-order, logout, account switch, role revocation, error clearing)');

    console.log('\n================================================================');
    console.log('  ALL TASK-002 SITE TREASURY SECURITY TESTS PASSED (100%)');
    console.log('================================================================\n');
  } finally {
    if (existingTreasuryUsdt) {
      await prisma.systemFinancialConfig.update({
        where: { key: 'site_treasury_usdt' },
        data: { value: existingTreasuryUsdt.value },
      }).catch(() => {});
    } else {
      await prisma.systemFinancialConfig.deleteMany({ where: { key: 'site_treasury_usdt' } }).catch(() => {});
    }
    await prisma.auditLog.deleteMany({
      where: { reason: { in: ['TASK-002.1 deposit verification', 'TASK-002.1 withdraw verification'] } },
    }).catch(() => {});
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

