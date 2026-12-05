import React from 'react';
import { FinancialReportsSection } from '../../../admin/FinancialReportsSection';

export const FinanceReportsWorkspace: React.FC = () => {
  return (
    <div className="space-y-4" data-testid="finance-reports-workspace">
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-slate-300 space-y-2">
        <div className="font-semibold text-amber-200 flex items-center gap-2">
          <span>Accounting Classification Guide: Cash vs. Revenue vs. Profit</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5">
            <div className="font-semibold text-slate-100">Gross Order Volume</div>
            <div className="text-slate-400 mt-0.5">
              Total client order value processed; includes booster payouts &amp; escrow pass-throughs, not net revenue.
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5">
            <div className="font-semibold text-emerald-300">Platform Fee Revenue &amp; P&amp;L</div>
            <div className="text-slate-400 mt-0.5">
              Earned commissions and service fees minus operating expenses and direct payout costs.
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5">
            <div className="font-semibold text-sky-300">Internal Transfers</div>
            <div className="text-slate-400 mt-0.5">
              Moving funds between your own USD/Toman/bank accounts is cash relocation, never profit or expense.
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5">
            <div className="font-semibold text-purple-300">Capital &amp; Corrections</div>
            <div className="text-slate-400 mt-0.5">
              Owner capital injections and balance corrections adjust cash balances without inflating earned profit.
            </div>
          </div>
        </div>
      </div>

      <FinancialReportsSection />
    </div>
  );
};
