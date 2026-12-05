import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../hooks/useAuth';
import { fetchFinancialAccounts } from '../../../../services/financialAccounts';
import { fetchUserFinancialRole } from '../../../../services/financialLedger';
import type { FinancialAccountItem } from '../../../../types/financialAccounts';
import type { UserFinancialRoleInfo } from '../../../../types/financialLedger';
import {
  FinanceRequestTracker,
  resolveIdentityScopedFinanceState,
} from '../../../../utils/financeCenterStateGuard';
import { HistoricalSnapshotsSection } from '../../../admin/HistoricalSnapshotsSection';
import { AdvancedAnalyticsSection } from '../../../admin/AdvancedAnalyticsSection';
import { FinancialLedgerSection } from '../../../admin/FinancialLedgerSection';
import { AdminFinanceOverviewWorkspace } from '../../../admin/AdminFinanceOverviewWorkspace';
import { TransfersExchangeSection } from '../../../admin/TransfersExchangeSection';
import { AutomatedReportingSection } from '../../../admin/AutomatedReportingSection';
import { FinancialAuditLogsSection } from '../../../admin/FinancialAuditLogsSection';
import type { FinanceCenterSection } from '../../../../types/financeCenter';
import {
  AdvancedAccountingNavigation,
  AdvancedViewKey,
  normalizeAdvancedViewKey,
} from './AdvancedAccountingNavigation';
import { FinanceReportsWorkspace } from './FinanceReportsWorkspace';
import { FinanceReconciliationWorkspace } from './FinanceReconciliationWorkspace';
import { FinanceIntegrityWorkspace } from './FinanceIntegrityWorkspace';

interface AdvancedAccountingWorkspaceProps {
  onNavigateSection: (section: FinanceCenterSection) => void;
  onNavigateTab: (tab: string) => void;
}

interface ScopedAdvancedData {
  accounts: FinancialAccountItem[];
  userRole: UserFinancialRoleInfo | null;
}

export const AdvancedAccountingWorkspace: React.FC<AdvancedAccountingWorkspaceProps> = ({
  onNavigateSection,
  onNavigateTab,
}) => {
  const { user, hasRole } = useAuth();
  const currentDiscordId = user?.discordId ?? null;
  const isOwnerUser = Boolean(user && hasRole('owner'));

  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = normalizeAdvancedViewKey(searchParams.get('view'));

  const requestTrackerRef = useRef(new FinanceRequestTracker());
  const [scopedData, setScopedData] = useState<{
    ownerDiscordId: string;
    data: ScopedAdvancedData;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedData = resolveIdentityScopedFinanceState(
    scopedData,
    currentDiscordId,
    isOwnerUser
  );

  const accounts = resolvedData?.accounts ?? [];
  const userRole = resolvedData?.userRole ?? null;

  const handleSelectView = useCallback(
    (view: AdvancedViewKey) => {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'finance');
      next.set('section', 'advanced');
      next.set('view', view);
      setSearchParams(next, { replace: false });
    },
    [searchParams, setSearchParams]
  );

  const loadWorkspace = useCallback(async () => {
    if (!currentDiscordId || !isOwnerUser) {
      requestTrackerRef.current.invalidateAll();
      setScopedData(null);
      setLoading(false);
      return;
    }

    const gen = requestTrackerRef.current.begin('advanced-workspace');
    setLoading(true);
    setError(null);
    try {
      const [accountsRes, roleRes] = await Promise.all([
        fetchFinancialAccounts(),
        fetchUserFinancialRole(),
      ]);
      if (!requestTrackerRef.current.isCurrent('advanced-workspace', gen)) return;

      setScopedData({
        ownerDiscordId: currentDiscordId,
        data: {
          accounts: Array.isArray(accountsRes?.accounts) ? accountsRes.accounts : [],
          userRole: roleRes ?? null,
        },
      });
    } catch (err: any) {
      if (!requestTrackerRef.current.isCurrent('advanced-workspace', gen)) return;
      setScopedData(null);
      setError(err?.message || 'Failed to load advanced accounting context');
    } finally {
      if (requestTrackerRef.current.isCurrent('advanced-workspace', gen)) {
        setLoading(false);
      }
    }
  }, [currentDiscordId, isOwnerUser]);

  useEffect(() => {
    requestTrackerRef.current.invalidateAll();
    setScopedData(null);
    setError(null);

    if (currentDiscordId && isOwnerUser) {
      void loadWorkspace();
    } else {
      setLoading(false);
    }

    return () => {
      requestTrackerRef.current.invalidateAll();
    };
  }, [currentDiscordId, isOwnerUser, loadWorkspace]);

  const clearingAccounts = useMemo(
    () =>
      accounts.filter(
        (acc) =>
          acc.accountRef === 'clearing_adjustment_usd' ||
          acc.accountRef === 'clearing_adjustment_irr' ||
          String(acc.accountType) === 'CLEARING'
      ),
    [accounts]
  );

  if (!isOwnerUser || !currentDiscordId) {
    return null;
  }

  return (
    <div className="space-y-5" data-testid="advanced-accounting-workspace" data-active-view={activeView}>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">Advanced Accounting &amp; Audit</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Specialist reporting, double-entry ledger, bank reconciliation, FX configuration, and read-only financial integrity inspection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-200 transition"
          >
            {loading ? 'Refreshing...' : 'Refresh Context'}
          </button>
        </div>
      </div>

      <AdvancedAccountingNavigation activeView={activeView} onSelectView={handleSelectView} />

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="pt-1" data-testid={`advanced-view-${activeView}`}>
        {activeView === 'reports' && <FinanceReportsWorkspace />}

        {activeView === 'snapshots' && <HistoricalSnapshotsSection />}

        {activeView === 'analytics' && <AdvancedAnalyticsSection />}

        {activeView === 'ledger' && (
          <FinancialLedgerSection
            accounts={accounts}
            userRole={userRole}
            onRefreshWorkspace={loadWorkspace}
          />
        )}

        {activeView === 'reconciliation' && (
          <FinanceReconciliationWorkspace
            accounts={accounts}
            userRole={userRole}
            onRefreshWorkspace={loadWorkspace}
            onNavigateToAccounts={() => onNavigateSection('accounts')}
          />
        )}

        {activeView === 'technical-accounts' && (
          <div className="space-y-4" data-testid="technical-clearing-accounts-view">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Technical Clearing &amp; Adjustment Accounts
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('accounts')}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-400/50 text-indigo-200 hover:bg-indigo-600/30 text-xs font-medium transition"
                >
                  Manage Operational Accounts
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Technical clearing accounts (<code className="text-slate-200">clearing_adjustment_usd</code>,{' '}
                <code className="text-slate-200">clearing_adjustment_irr</code>) absorb double-entry balancing offsets for manual corrections and are kept strictly separate from operational cash wallets.
              </p>
            </div>

            {clearingAccounts.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
                No technical clearing accounts have been provisioned yet. They are created automatically when double-entry balance corrections require an offset account.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {clearingAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{acc.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                        {acc.currency}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">{acc.accountRef}</div>
                    <div className="text-xs text-slate-300 pt-1">
                      Current Balance:{' '}
                      <span className="font-semibold text-white">
                        {acc.formattedCurrent || String(acc.currentBalance)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeView === 'solvency' && (
          <div className="space-y-4" data-testid="finance-solvency-view">
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs text-sky-200">
              <strong>Liquidity vs. Receivables Notice:</strong> Operational treasury cash reflects settled balances in your wallets/banks, whereas platform receivables and pending escrow obligations represent future settlements or client liabilities.
            </div>
            <AdminFinanceOverviewWorkspace onNavigateTab={onNavigateTab} />
          </div>
        )}

        {activeView === 'rates' && (
          <TransfersExchangeSection accounts={accounts} onRefreshWorkspace={loadWorkspace} />
        )}

        {activeView === 'automated-reporting' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs text-emerald-200">
              <strong>Live Payout &amp; Collection Safety Gates:</strong> Live automated payouts and collections remain controlled strictly by server environment flags and cannot be bypassed from the UI. Inspect live gate states in the{' '}
              <button
                type="button"
                onClick={() => handleSelectView('integrity')}
                className="underline font-semibold hover:text-white"
              >
                Financial Integrity Inspection
              </button>{' '}
              view.
            </div>
            <AutomatedReportingSection />
          </div>
        )}

        {activeView === 'audit' && (
          <FinancialAuditLogsSection
            accounts={accounts}
            userRole={userRole}
            onRefreshWorkspace={loadWorkspace}
          />
        )}

        {activeView === 'integrity' && (
          <FinanceIntegrityWorkspace
            onNavigateSection={onNavigateSection}
            onSelectAdvancedView={handleSelectView}
          />
        )}
      </div>
    </div>
  );
};
