import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../../hooks/useAuth';
import { fetchOwnerFinanceIntegrity } from '../../../../services/ownerFinanceAdvanced';
import {
  FinanceRequestTracker,
  resolveIdentityScopedFinanceState,
} from '../../../../utils/financeCenterStateGuard';
import type {
  IntegrityCheckStatus,
  OwnerFinanceIntegrityResponse,
} from '../../../../types/financeAdvanced';
import type { FinanceCenterSection } from '../../../../types/financeCenter';
import type { AdvancedViewKey } from './AdvancedAccountingNavigation';

interface FinanceIntegrityWorkspaceProps {
  onNavigateSection?: (section: FinanceCenterSection) => void;
  onSelectAdvancedView?: (view: AdvancedViewKey) => void;
}

const STATUS_BADGE_MAP: Record<IntegrityCheckStatus, { label: string; classes: string }> = {
  PASSED: {
    label: 'PASSED',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  WARNING: {
    label: 'WARNING',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  FAILED: {
    label: 'FAILED',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  },
  NOT_CHECKED: {
    label: 'NOT_CHECKED',
    classes: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
  },
  UNAVAILABLE: {
    label: 'UNAVAILABLE',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  },
};

export const FinanceIntegrityWorkspace: React.FC<FinanceIntegrityWorkspaceProps> = ({
  onNavigateSection,
  onSelectAdvancedView,
}) => {
  const { user, hasRole } = useAuth();
  const currentDiscordId = user?.discordId ?? null;
  const isOwnerUser = Boolean(user && hasRole('owner'));

  const requestTrackerRef = useRef(new FinanceRequestTracker());
  const [scopedReport, setScopedReport] = useState<{
    ownerDiscordId: string;
    data: OwnerFinanceIntegrityResponse;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report = resolveIdentityScopedFinanceState(
    scopedReport,
    currentDiscordId,
    isOwnerUser
  );

  const loadIntegrity = useCallback(async () => {
    if (!currentDiscordId || !isOwnerUser) {
      requestTrackerRef.current.invalidateAll();
      setScopedReport(null);
      setLoading(false);
      return;
    }

    const gen = requestTrackerRef.current.begin('integrity');
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOwnerFinanceIntegrity();
      if (!requestTrackerRef.current.isCurrent('integrity', gen)) return;
      setScopedReport({ ownerDiscordId: currentDiscordId, data });
    } catch (err: any) {
      if (!requestTrackerRef.current.isCurrent('integrity', gen)) return;
      setScopedReport(null);
      setError(err?.message || 'Failed to run financial integrity inspection');
    } finally {
      if (requestTrackerRef.current.isCurrent('integrity', gen)) {
        setLoading(false);
      }
    }
  }, [currentDiscordId, isOwnerUser]);

  useEffect(() => {
    requestTrackerRef.current.invalidateAll();
    setScopedReport(null);
    setError(null);

    if (currentDiscordId && isOwnerUser) {
      void loadIntegrity();
    } else {
      setLoading(false);
    }

    return () => {
      requestTrackerRef.current.invalidateAll();
    };
  }, [currentDiscordId, isOwnerUser, loadIntegrity]);

  if (!isOwnerUser || !currentDiscordId) {
    return null;
  }

  return (
    <div className="space-y-4" data-testid="finance-integrity-workspace">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white">
              Read-Only Financial Integrity Inspection
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 border border-slate-700 text-slate-300">
              READ-ONLY
            </span>
            {report && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  STATUS_BADGE_MAP[report.overallStatus].classes
                }`}
                data-testid="integrity-overall-status"
              >
                {report.overallStatus}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Inspects account balance invariants, ledger coverage, double-entry records, reconciliation discrepancies, and live payout gates without mutating any state.
          </p>
          {report?.checkedAt && (
            <p className="text-[11px] text-slate-500 mt-1">
              Last checked: {new Date(report.checkedAt).toLocaleString()}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectAdvancedView && (
            <>
              <button
                type="button"
                onClick={() => onSelectAdvancedView('reconciliation')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/70 text-xs text-slate-200 hover:bg-slate-800 transition"
              >
                Reconciliation
              </button>
              <button
                type="button"
                onClick={() => onSelectAdvancedView('ledger')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/70 text-xs text-slate-200 hover:bg-slate-800 transition"
              >
                General Ledger
              </button>
            </>
          )}
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection('accounts')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/70 text-xs text-slate-200 hover:bg-slate-800 transition"
            >
              Accounts
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadIntegrity()}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white transition"
          >
            {loading ? 'Inspecting...' : 'Re-Run Inspection'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <div className="text-[11px] text-emerald-300">Passed</div>
              <div className="text-lg font-bold text-white">{report.summaryCounts.passed}</div>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="text-[11px] text-amber-300">Warnings</div>
              <div className="text-lg font-bold text-white">{report.summaryCounts.warning}</div>
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
              <div className="text-[11px] text-rose-300">Failed</div>
              <div className="text-lg font-bold text-white">{report.summaryCounts.failed}</div>
            </div>
            <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-3">
              <div className="text-[11px] text-slate-300">Not Checked</div>
              <div className="text-lg font-bold text-white">{report.summaryCounts.notChecked}</div>
            </div>
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
              <div className="text-[11px] text-sky-300">Unavailable</div>
              <div className="text-lg font-bold text-white">{report.summaryCounts.unavailable}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            {report.checks.map((check) => {
              const badge = STATUS_BADGE_MAP[check.status];
              return (
                <div
                  key={check.id}
                  data-integrity-check={check.id}
                  data-integrity-status={check.status}
                  className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-white">{check.title}</div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{check.summary}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                    <span>
                      <strong>Scope:</strong> {check.scope}
                    </span>
                    <span>
                      <strong>Data Source:</strong> {check.dataSource}
                    </span>
                  </div>
                  {check.details && check.details.length > 0 && (
                    <ul className="mt-1.5 space-y-1 rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 text-[11px] text-amber-200 font-mono">
                      {check.details.map((detail, idx) => (
                        <li key={idx}>• {detail}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
