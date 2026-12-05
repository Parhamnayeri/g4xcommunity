/**
 * scripts/test-finance-final-frontend.cjs
 *
 * TASK-004.4 Frontend Unit + Real React Component Behavioral Suite:
 *  - 5 primary Finance Center sections (Overview, Accounts, Transactions, Payments, Advanced)
 *  - AdvancedAccountingWorkspace 4 progressive-disclosure groups & ?view= navigation
 *  - Invalid ?view= fallback to 'reports'
 *  - FinanceIntegrityWorkspace honest status rendering (PASSED, NOT_CHECKED, UNAVAILABLE, READ-ONLY)
 *  - FinanceReportsWorkspace & FinanceReconciliationWorkspace rendering
 *  - Account switching & Owner role revocation pre-effect clearing across Advanced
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

function collectText(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (node.children) return node.children.map(collectText).join(' ');
  return '';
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

// 1. Unit tests for normalizeAdvancedViewKey & group structure
const {
  ADVANCED_VIEW_GROUPS,
  ADVANCED_VIEW_KEYS,
  normalizeAdvancedViewKey,
} = require(path.join(
  process.cwd(),
  'frontend',
  'src',
  'components',
  'owner',
  'finance',
  'advanced',
  'AdvancedAccountingNavigation.tsx'
));

assert.equal(ADVANCED_VIEW_GROUPS.length, 4, 'Must have 4 progressive-disclosure groups');
assert.equal(normalizeAdvancedViewKey('integrity'), 'integrity');
assert.equal(normalizeAdvancedViewKey('reports'), 'reports');
assert.equal(normalizeAdvancedViewKey('nonexistent_view'), 'reports', 'Invalid ?view= must default to reports');
assert.equal(normalizeAdvancedViewKey(null), 'reports');
assert.ok(ADVANCED_VIEW_KEYS.includes('technical-accounts'));
console.log('✅ [PASS] 1. AdvancedAccountingNavigation 4-group structure & ?view= normalization');

// 2. Setup auth + API mocks before loading workspace components
let authState = {
  user: { discordId: 'owner-1', username: 'OwnerOne', roles: ['owner', 'admin'] },
  isOwner: true,
  isAuthenticated: true,
  isLoading: false,
  hasRole: (r) => authState.user?.roles?.includes(r) ?? false,
};

const useAuthPath = require.resolve(path.join(process.cwd(), 'frontend', 'src', 'hooks', 'useAuth'));
require.cache[useAuthPath] = {
  id: useAuthPath,
  filename: useAuthPath,
  loaded: true,
  exports: {
    useAuth: () => authState,
  },
};

// Mock heavy admin child components to isolate TASK-004.4 wrapper & navigation behavior
const mockAdminComponent = (relPath, exportName, marker) => {
  const full = require.resolve(path.join(process.cwd(), 'frontend', 'src', 'components', 'admin', relPath));
  require.cache[full] = {
    id: full,
    filename: full,
    loaded: true,
    exports: {
      [exportName]: () => React.createElement('div', { 'data-mock': exportName }, marker),
    },
  };
};

mockAdminComponent('FinancialReportsSection.tsx', 'FinancialReportsSection', 'MOCK_FINANCIAL_REPORTS');
mockAdminComponent('HistoricalSnapshotsSection.tsx', 'HistoricalSnapshotsSection', 'MOCK_HISTORICAL_SNAPSHOTS');
mockAdminComponent('AdvancedAnalyticsSection.tsx', 'AdvancedAnalyticsSection', 'MOCK_ADVANCED_ANALYTICS');
mockAdminComponent('FinancialLedgerSection.tsx', 'FinancialLedgerSection', 'MOCK_FINANCIAL_LEDGER');
mockAdminComponent('BalanceReconciliationSection.tsx', 'BalanceReconciliationSection', 'MOCK_BALANCE_RECONCILIATION');
mockAdminComponent('AdminFinanceOverviewWorkspace.tsx', 'AdminFinanceOverviewWorkspace', 'MOCK_ADMIN_SOLVENCY');
mockAdminComponent('TransfersExchangeSection.tsx', 'TransfersExchangeSection', 'MOCK_TRANSFERS_EXCHANGE');
mockAdminComponent('AutomatedReportingSection.tsx', 'AutomatedReportingSection', 'MOCK_AUTOMATED_REPORTING');
mockAdminComponent('FinancialAuditLogsSection.tsx', 'FinancialAuditLogsSection', 'MOCK_AUDIT_LOGS');

let integrityFetchDeferred = null;
const defaultIntegrityPayload = {
  success: true,
  readOnly: true,
  checkedAt: '2026-12-05T12:00:00.000Z',
  overallStatus: 'NOT_CHECKED',
  summaryCounts: { passed: 2, warning: 0, failed: 0, notChecked: 5, unavailable: 1 },
  checks: [
    {
      id: 'account_balance_consistency',
      title: 'Account Balance Consistency',
      status: 'PASSED',
      scope: 'All FinancialAccount records',
      dataSource: 'financial_accounts',
      summary: 'All 2 financial account(s) satisfy available + reserved = current.',
      metrics: { accountCount: 2, mismatchCount: 0 },
    },
    {
      id: 'double_entry_trial_balance',
      title: 'Double-Entry Journal Trial Balance',
      status: 'NOT_CHECKED',
      scope: 'DoubleEntryJournalRecord ledger',
      dataSource: 'double_entry_journal',
      summary: '0 posted double-entry journal records exist; trial balance not checked.',
      metrics: { journalEntryCount: 0, violationCount: 0 },
    },
    {
      id: 'external_settlement_sync',
      title: 'External Bank & On-Chain Settlement Verification',
      status: 'UNAVAILABLE',
      scope: 'External bank statements & blockchain nodes',
      dataSource: 'External providers (not connected)',
      summary: 'Automated live verification is unavailable in this read-only inspector.',
      metrics: { connectedProviders: 0 },
    },
  ],
  safetyFlags: {
    ESCROW_RELEASE_ENABLED: false,
    FINANCE_V2_LIVE_PAYOUTS_ENABLED: false,
    NOWPAYMENTS_LIVE_COLLECTION_ENABLED: false,
  },
};

const makeJsonRes = (payload) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => payload,
  text: async () => JSON.stringify(payload),
});

global.fetch = async (url) => {
  const u = String(url);
  if (u.includes('/api/owner/finance-center/overview')) {
    return makeJsonRes({
      success: true,
      totals: { usdTotalCents: 10000, irrTotalTomans: 5000000 },
      accountsSummary: { activeCount: 2 },
      pendingItems: {
        pendingDepositReviewsCount: 0,
        pendingBoosterWithdrawalsCount: 0,
        pendingPlatformWithdrawalsCount: 0,
      },
      recentTransactions: [],
      platformTreasury: null,
      lastUpdated: '2026-12-05T12:00:00.000Z',
    });
  }
  if (u.includes('/api/admin/financial-accounts')) {
    return makeJsonRes({
      success: true,
      accounts: [
        {
          id: 'clr-usd',
          accountRef: 'clearing_adjustment_usd',
          name: 'Clearing Adjustment USD',
          category: 'INTERNAL',
          accountType: 'CLEARING',
          currency: 'USD',
          currentBalance: 0,
          formattedCurrentBalance: '$0.00',
        },
      ],
    });
  }
  if (u.includes('/api/admin/financial-ledger/role-tier')) {
    return makeJsonRes({ success: true, role: 'OWNER', tier: 1 });
  }
  if (u.includes('/api/owner/finance-center/integrity')) {
    if (integrityFetchDeferred) {
      const data = await integrityFetchDeferred.promise;
      return makeJsonRes(data);
    }
    return makeJsonRes(defaultIntegrityPayload);
  }
  return makeJsonRes({ success: true });
};

const { OwnerFinanceCenter } = require(
  path.join(process.cwd(), 'frontend', 'src', 'components', 'owner', 'finance', 'OwnerFinanceCenter.tsx')
);

async function flush() {
  await act(async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  });
}

async function run() {
  let renderer;
  const mount = async (initialEntry) => {
    await act(async () => {
      renderer = create(
        React.createElement(
          MemoryRouter,
          { initialEntries: [initialEntry] },
          React.createElement(
            Routes,
            null,
            React.createElement(Route, {
              path: '/owner',
              element: React.createElement(OwnerFinanceCenter, { onNavigateTab: () => {} }),
            })
          )
        )
      );
    });
    await flush();
  };

  // 3. Verify 5 primary sections and AdvancedAccountingWorkspace default (?view=reports)
  await mount('/owner?tab=finance&section=advanced');
  let txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Overview') && txt.includes('Accounts') && txt.includes('Transactions') && txt.includes('Payments') && txt.includes('Advanced'), 'Must render all 5 primary Finance Center sections');
  assert.ok(txt.includes('Reports & Analytics') && txt.includes('Accounting & Reconciliation') && txt.includes('Treasury & Financial Settings') && txt.includes('Security & Audit'), 'Must render all 4 Advanced Accounting groups');
  assert.ok(txt.includes('MOCK_FINANCIAL_REPORTS') && txt.includes('Accounting Classification Guide'), 'Default advanced view must render FinanceReportsWorkspace');
  console.log('✅ [PASS] 2. 5 primary sections + 4 Advanced groups + FinanceReportsWorkspace default');

  // 4. Invalid ?view= falls back to reports
  await mount('/owner?tab=finance&section=advanced&view=invalid_xyz');
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('MOCK_FINANCIAL_REPORTS'), 'Invalid ?view= must fall back to reports');

  // 5. ?view=reconciliation renders FinanceReconciliationWorkspace
  await mount('/owner?tab=finance&section=advanced&view=reconciliation');
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Evidence-Based Balance Reconciliation') && txt.includes('MOCK_BALANCE_RECONCILIATION') && txt.includes('Difference Detected'));

  // 6. ?view=technical-accounts isolates clearing accounts
  await mount('/owner?tab=finance&section=advanced&view=technical-accounts');
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('Technical Clearing & Adjustment Accounts') && txt.includes('clearing_adjustment_usd'));

  // 7. ?view=integrity renders honest read-only statuses
  await mount('/owner?tab=finance&section=advanced&view=integrity');
  txt = collectText(renderer.toJSON());
  assert.ok(txt.includes('READ-ONLY') && txt.includes('PASSED') && txt.includes('NOT_CHECKED') && txt.includes('UNAVAILABLE'));
  console.log('✅ [PASS] 3. ?view= routing, fallback, reconciliation, technical-accounts, and honest integrity UI');

  // 8. Account switch & role revocation pre-effect clearing with delayed integrity response
  integrityFetchDeferred = createDeferred();
  await mount('/owner?tab=finance&section=advanced&view=integrity');
  // Switch user before delayed response resolves
  authState = {
    user: { discordId: 'admin-2', username: 'NotOwner', roles: ['admin'] },
    isOwner: false,
    isAuthenticated: true,
    isLoading: false,
    hasRole: (r) => r === 'admin',
  };
  await act(async () => {
    renderer.update(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/owner?tab=finance&section=advanced&view=integrity'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/owner',
            element: React.createElement(OwnerFinanceCenter, { onNavigateTab: () => {} }),
          })
        )
      )
    );
  });
  integrityFetchDeferred.resolve(defaultIntegrityPayload);
  await act(async () => {
    await Promise.resolve();
  });
  txt = collectText(renderer.toJSON());
  assert.ok(!txt.includes('Account Balance Consistency'), 'Revoked owner must not render integrity data');
  console.log('✅ [PASS] 4. Pre-effect & stale response isolation on Owner role revocation');

  console.log('=== TASK-004.4 FINANCE CENTER FINAL FRONTEND SUITE PASSED ===');
}

run().catch((err) => {
  console.error('FRONTEND FINAL SUITE FAILED:', err);
  process.exit(1);
});
