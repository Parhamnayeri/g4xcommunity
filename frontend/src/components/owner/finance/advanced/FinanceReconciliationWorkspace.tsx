import React from 'react';
import { BalanceReconciliationSection } from '../../../admin/BalanceReconciliationSection';
import type { FinancialAccountItem } from '../../../../types/financialAccounts';
import type { UserFinancialRoleInfo } from '../../../../types/financialLedger';

interface FinanceReconciliationWorkspaceProps {
  accounts: FinancialAccountItem[];
  userRole: UserFinancialRoleInfo | null;
  onRefreshWorkspace: () => Promise<void>;
  onNavigateToAccounts?: () => void;
}

export const FinanceReconciliationWorkspace: React.FC<FinanceReconciliationWorkspaceProps> = ({
  accounts,
  userRole,
  onRefreshWorkspace,
  onNavigateToAccounts,
}) => {
  return (
    <div className="space-y-4" data-testid="finance-reconciliation-workspace">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Evidence-Based Balance Reconciliation
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare ledger system balances against verified bank, exchange, or wallet statements.
            </p>
          </div>
          {onNavigateToAccounts && (
            <button
              type="button"
              onClick={onNavigateToAccounts}
              className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-400/50 text-indigo-200 hover:bg-indigo-600/30 text-xs font-medium transition"
            >
              Open Accounts for Balance Correction
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
            <div className="font-semibold text-emerald-300">Reconciled</div>
            <div className="text-slate-400 mt-0.5">
              System balance matches verified external statement (difference = 0).
            </div>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-2.5">
            <div className="font-semibold text-rose-300">Difference Detected</div>
            <div className="text-slate-400 mt-0.5">
              Discrepancy recorded; investigate missing entries or perform a Balance Correction.
            </div>
          </div>
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5">
            <div className="font-semibold text-amber-300">Pending Review</div>
            <div className="text-slate-400 mt-0.5">
              Awaiting statement upload or second-person verification.
            </div>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-2.5">
            <div className="font-semibold text-slate-300">Unable to Verify</div>
            <div className="text-slate-400 mt-0.5">
              External provider/bank API is not connected; manual statement verification required.
            </div>
          </div>
        </div>
      </div>

      <BalanceReconciliationSection
        accounts={accounts}
        userRole={userRole}
        onRefreshWorkspace={onRefreshWorkspace}
      />
    </div>
  );
};
