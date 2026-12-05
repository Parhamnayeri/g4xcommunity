import React from 'react';

export type AdvancedViewKey =
  | 'reports'
  | 'snapshots'
  | 'analytics'
  | 'ledger'
  | 'reconciliation'
  | 'technical-accounts'
  | 'solvency'
  | 'rates'
  | 'automated-reporting'
  | 'audit'
  | 'integrity';

export interface AdvancedViewItem {
  key: AdvancedViewKey;
  label: string;
  description: string;
}

export interface AdvancedViewGroup {
  id: 'reports-analytics' | 'accounting-reconciliation' | 'treasury-settings' | 'security-audit';
  title: string;
  subtitle: string;
  items: AdvancedViewItem[];
}

export const ADVANCED_VIEW_GROUPS: AdvancedViewGroup[] = [
  {
    id: 'reports-analytics',
    title: 'Reports & Analytics',
    subtitle: 'P&L, periodic statements, snapshots & KPIs',
    items: [
      {
        key: 'reports',
        label: 'Financial Reports & P&L',
        description: 'Revenue, cost, net profit, and margin statements',
      },
      {
        key: 'snapshots',
        label: 'Historical Snapshots',
        description: 'Monthly & daily frozen treasury balance archives',
      },
      {
        key: 'analytics',
        label: 'Advanced Analytics',
        description: 'Cashflow trends, platform volume, and KPIs',
      },
    ],
  },
  {
    id: 'accounting-reconciliation',
    title: 'Accounting & Reconciliation',
    subtitle: 'Double-entry ledger, bank reconciliation & solvency',
    items: [
      {
        key: 'ledger',
        label: 'General Ledger & Journal',
        description: 'Account-by-account ledger entries and postings',
      },
      {
        key: 'reconciliation',
        label: 'Balance Reconciliation',
        description: 'Compare system balances vs verified bank/wallet statements',
      },
      {
        key: 'technical-accounts',
        label: 'Technical Clearing Accounts',
        description: 'Clearing & adjustment accounts isolated from operational cash',
      },
      {
        key: 'solvency',
        label: 'Treasury Solvency & Reserves',
        description: 'Platform liquidity vs client liabilities and receivables',
      },
    ],
  },
  {
    id: 'treasury-settings',
    title: 'Treasury & Financial Settings',
    subtitle: 'FX exchange rates & automated reporting schedules',
    items: [
      {
        key: 'rates',
        label: 'Exchange Rates (USD/IRR)',
        description: 'Configure and review active conversion rates',
      },
      {
        key: 'automated-reporting',
        label: 'Automated Reporting & Gates',
        description: 'Scheduled financial digests and live payout safety status',
      },
    ],
  },
  {
    id: 'security-audit',
    title: 'Security & Audit',
    subtitle: 'Immutable audit trail & read-only integrity checks',
    items: [
      {
        key: 'audit',
        label: 'Financial Audit Logs',
        description: 'Immutable record of owner & admin financial actions',
      },
      {
        key: 'integrity',
        label: 'Financial Integrity Inspection',
        description: 'Read-only verification of ledger, balance, and safety invariants',
      },
    ],
  },
];

export const ADVANCED_VIEW_KEYS: AdvancedViewKey[] = ADVANCED_VIEW_GROUPS.flatMap((group) =>
  group.items.map((item) => item.key)
);

export function normalizeAdvancedViewKey(raw: string | null | undefined): AdvancedViewKey {
  if (!raw) return 'reports';
  return (ADVANCED_VIEW_KEYS as string[]).includes(raw) ? (raw as AdvancedViewKey) : 'reports';
}

interface AdvancedAccountingNavigationProps {
  activeView: AdvancedViewKey;
  onSelectView: (view: AdvancedViewKey) => void;
}

export const AdvancedAccountingNavigation: React.FC<AdvancedAccountingNavigationProps> = ({
  activeView,
  onSelectView,
}) => {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3"
      data-testid="advanced-accounting-navigation"
    >
      {ADVANCED_VIEW_GROUPS.map((group) => {
        const isGroupActive = group.items.some((item) => item.key === activeView);
        return (
          <div
            key={group.id}
            className={`rounded-xl border p-3.5 transition ${
              isGroupActive
                ? 'border-indigo-500/40 bg-indigo-500/5'
                : 'border-slate-800 bg-slate-900/50'
            }`}
            data-group-id={group.id}
          >
            <div className="mb-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                {group.title}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{group.subtitle}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              {group.items.map((item) => {
                const selected = item.key === activeView;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectView(item.key)}
                    data-advanced-view={item.key}
                    aria-current={selected ? 'page' : undefined}
                    className={`text-left px-2.5 py-2 rounded-lg text-xs transition border ${
                      selected
                        ? 'bg-indigo-600/20 border-indigo-400/60 text-indigo-100 font-semibold'
                        : 'bg-slate-950/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>{item.label}</span>
                      {selected && (
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-400" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
