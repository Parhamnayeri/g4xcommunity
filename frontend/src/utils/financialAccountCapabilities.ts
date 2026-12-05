/**
 * frontend/src/utils/financialAccountCapabilities.ts
 *
 * Authoritative account grouping, capability matrix, currency/type compatibility,
 * and incoming/outgoing money classification rules for TASK-004.2.
 */

import {
  FinancialAccountItem,
  FinancialAccountType,
  FinancialCurrency,
} from '../types/financialAccounts';
import { FinanceCenterSection } from '../types/financeCenter';
import { FinancialSubTab } from '../components/admin/FinancialManagementWorkspace';

export type AccountVisualGroup =
  | 'PLATFORM'
  | 'BANK'
  | 'WALLET_TREASURY'
  | 'CASH'
  | 'TECHNICAL';

export interface UnifiedAccountAdapterItem {
  key: string;
  source: 'FINANCIAL_ACCOUNT' | 'SITE_TREASURY';
  id: string;
  accountRef: string;
  name: string;
  category: string;
  accountType: string;
  currency: 'USD' | 'IRR' | 'USDT';
  currencyLabel: string;
  currentBalance: number;
  availableBalance: number;
  reservedBalance: number;
  status: string;
  updatedAt: string | null;
  group: AccountVisualGroup;
  isTechnical: boolean;
  isProtectedSystem: boolean;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  cardNumber?: string | null;
  notes?: string | null;
  rawAccount?: FinancialAccountItem;
}

export interface AccountCapabilities {
  canMoneyIn: boolean;
  canMoneyOut: boolean;
  canEdit: boolean;
  canCorrectBalance: boolean;
  canToggleStatus: boolean;
  canViewHistory: boolean;
  canTransfer: boolean;
  disabledReason?: string;
}

const TECHNICAL_ACCOUNT_REFS = new Set([
  'clearing_adjustment_usd',
  'clearing_adjustment_irr',
]);

const PROTECTED_SYSTEM_REFS = new Set([
  'g4x_direct',
  'eldorado_main',
  'skycoach_main',
  'overgear_main',
  'kingboost_main',
  'wallet_usd_treasury',
  'wallet_toman_main',
  'bank_mellat_corporate',
  'bank_saman_ops',
  'cash_tehran_vault',
  'clearing_adjustment_usd',
  'clearing_adjustment_irr',
  'site_treasury_usdt',
  'site_treasury_irt',
]);

export function classifyAccountGroup(acc: {
  accountRef: string;
  category: string;
  accountType: string;
}): AccountVisualGroup {
  if (TECHNICAL_ACCOUNT_REFS.has(acc.accountRef) || acc.accountRef.startsWith('clearing_')) {
    return 'TECHNICAL';
  }
  if (acc.category === 'PLATFORM') return 'PLATFORM';
  if (acc.accountType === 'BANK_ACCOUNT') return 'BANK';
  if (acc.accountType === 'CASH_ACCOUNT') return 'CASH';
  return 'WALLET_TREASURY';
}

export function adaptFinancialAccount(acc: FinancialAccountItem): UnifiedAccountAdapterItem {
  const group = classifyAccountGroup(acc);
  const currency = (acc.currency === 'IRR' ? 'IRR' : 'USD') as 'USD' | 'IRR';
  return {
    key: `fa:${acc.id}`,
    source: 'FINANCIAL_ACCOUNT',
    id: acc.id,
    accountRef: acc.accountRef,
    name: acc.name,
    category: acc.category,
    accountType: acc.accountType,
    currency,
    currencyLabel: currency === 'IRR' ? 'Toman' : 'USD',
    currentBalance: acc.currentBalance,
    availableBalance: acc.availableBalance,
    reservedBalance: acc.reservedBalance,
    status: acc.status,
    updatedAt: acc.updatedAt,
    group,
    isTechnical: group === 'TECHNICAL',
    isProtectedSystem: PROTECTED_SYSTEM_REFS.has(acc.accountRef),
    bankName: acc.bankName,
    accountNumber: acc.accountNumber,
    iban: acc.iban,
    cardNumber: acc.cardNumber,
    notes: acc.notes,
    rawAccount: acc,
  };
}

export function adaptSiteTreasuryAccounts(treasury: {
  usdtBalance: number;
  irtBalance: number;
}): UnifiedAccountAdapterItem[] {
  return [
    {
      key: 'treasury:site_treasury_usdt',
      source: 'SITE_TREASURY',
      id: 'site_treasury_usdt',
      accountRef: 'site_treasury_usdt',
      name: 'Site USDT Treasury',
      category: 'SITE_TREASURY',
      accountType: 'SITE_TREASURY_USDT',
      currency: 'USDT',
      currencyLabel: 'USDT',
      currentBalance: treasury.usdtBalance,
      availableBalance: treasury.usdtBalance,
      reservedBalance: 0,
      status: 'ACTIVE',
      updatedAt: null,
      group: 'WALLET_TREASURY',
      isTechnical: false,
      isProtectedSystem: true,
      notes: 'Separate SystemFinancialConfig treasury store (USDT)',
    },
    {
      key: 'treasury:site_treasury_irt',
      source: 'SITE_TREASURY',
      id: 'site_treasury_irt',
      accountRef: 'site_treasury_irt',
      name: 'Site IRT Treasury',
      category: 'SITE_TREASURY',
      accountType: 'SITE_TREASURY_IRT',
      currency: 'IRR',
      currencyLabel: 'Toman',
      currentBalance: treasury.irtBalance,
      availableBalance: treasury.irtBalance,
      reservedBalance: 0,
      status: 'ACTIVE',
      updatedAt: null,
      group: 'WALLET_TREASURY',
      isTechnical: false,
      isProtectedSystem: true,
      notes: 'Separate SystemFinancialConfig treasury store (IRT / Toman)',
    },
  ];
}

export function getAccountCapabilities(item: UnifiedAccountAdapterItem): AccountCapabilities {
  if (item.isTechnical) {
    return {
      canMoneyIn: false,
      canMoneyOut: false,
      canEdit: false,
      canCorrectBalance: false,
      canToggleStatus: false,
      canViewHistory: true,
      canTransfer: false,
      disabledReason:
        'Technical clearing account — manage through Advanced Accounting only.',
    };
  }

  if (item.source === 'SITE_TREASURY') {
    return {
      canMoneyIn: true,
      canMoneyOut: true,
      canEdit: false,
      canCorrectBalance: false,
      canToggleStatus: false,
      canViewHistory: false,
      canTransfer: false,
      disabledReason:
        'Site Treasury uses dedicated Owner Treasury adjustment controls (SystemFinancialConfig).',
    };
  }

  const isActive = item.status === 'ACTIVE';
  return {
    canMoneyIn: isActive,
    canMoneyOut: isActive && item.availableBalance > 0,
    canEdit: true,
    canCorrectBalance: isActive,
    canToggleStatus: true,
    canViewHistory: true,
    canTransfer: isActive,
    disabledReason: !isActive
      ? `Account is ${item.status}. Activate the account before recording movements.`
      : undefined,
  };
}

export interface CreatableAccountTypeOption {
  accountType: FinancialAccountType;
  label: string;
  category: 'PLATFORM' | 'INTERNAL';
  supportedCurrencies: FinancialCurrency[];
  requiresBankDetails: boolean;
}

export const CREATABLE_ACCOUNT_TYPES: CreatableAccountTypeOption[] = [
  {
    accountType: 'USD_WALLET',
    label: 'USD Wallet / Treasury',
    category: 'INTERNAL',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'TOMAN_WALLET',
    label: 'Toman Wallet',
    category: 'INTERNAL',
    supportedCurrencies: ['IRR'],
    requiresBankDetails: false,
  },
  {
    accountType: 'BANK_ACCOUNT',
    label: 'Bank Account',
    category: 'INTERNAL',
    supportedCurrencies: ['IRR', 'USD'],
    requiresBankDetails: true,
  },
  {
    accountType: 'CASH_ACCOUNT',
    label: 'Cash Vault / Physical Cash',
    category: 'INTERNAL',
    supportedCurrencies: ['IRR', 'USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'G4X_DIRECT',
    label: 'G4X Direct Platform',
    category: 'PLATFORM',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'ELDORADO',
    label: 'Eldorado Platform',
    category: 'PLATFORM',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'SKYCOACH',
    label: 'Skycoach Platform',
    category: 'PLATFORM',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'OVERGEAR',
    label: 'Overgear Platform',
    category: 'PLATFORM',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
  {
    accountType: 'KINGBOOST',
    label: 'Kingboost Platform',
    category: 'PLATFORM',
    supportedCurrencies: ['USD'],
    requiresBankDetails: false,
  },
];

export interface MoneyMovementCategoryOption {
  key: string;
  label: string;
  description: string;
  redirectSection?: FinanceCenterSection;
  redirectSubTab?: FinancialSubTab;
  redirectNotice?: string;
}

export const MONEY_IN_CATEGORIES: MoneyMovementCategoryOption[] = [
  {
    key: 'OWNER_CAPITAL',
    label: 'Owner Capital Injection',
    description: 'Owner-funded capital contribution (recorded as capital, not revenue).',
  },
  {
    key: 'EXTERNAL_FUNDS',
    label: 'External Funds Received',
    description: 'External funds deposited into this account outside internal transfers.',
  },
  {
    key: 'PLATFORM_PAYOUT_REDIRECT',
    label: 'Platform Payout / Internal Transfer',
    description: 'Moving funds from an existing Platform account should use Transfers & Exchange.',
    redirectSection: 'transactions',
    redirectSubTab: 'transfers',
    redirectNotice: 'Use Transfers & Exchange so balances are not double-counted.',
  },
  {
    key: 'USER_DEPOSIT_REDIRECT',
    label: 'User Deposit Verification',
    description: 'Customer/advertiser deposits must follow the Deposit Verification lifecycle.',
    redirectSection: 'payments',
    redirectSubTab: 'deposits',
    redirectNotice: 'Route to User Payments & Deposits for verified wallet crediting.',
  },
  {
    key: 'OTHER_INCOMING',
    label: 'Other Incoming Funds',
    description: 'Other legitimate incoming funds with a documented reason.',
  },
];

export const MONEY_OUT_CATEGORIES: MoneyMovementCategoryOption[] = [
  {
    key: 'OPERATING_EXPENSE',
    label: 'Operating Expense',
    description: 'Bookkeeping record of an operating or infrastructure expense.',
  },
  {
    key: 'OWNER_WITHDRAWAL',
    label: 'Owner Withdrawal',
    description: 'Bookkeeping record of an Owner draw from this account.',
  },
  {
    key: 'EXTERNAL_PAYMENT',
    label: 'External Payment (Bookkeeping Record)',
    description: 'Records an already-executed external payment; does not send funds automatically.',
  },
  {
    key: 'PLATFORM_FEE',
    label: 'Platform Fee',
    description: 'Recorded platform or processing fee deduction.',
  },
  {
    key: 'BOOSTER_PAYOUT_REDIRECT',
    label: 'Booster / Platform Withdrawal Queue',
    description: 'Actual booster and platform withdrawals must go through Withdrawal Operations.',
    redirectSection: 'payments',
    redirectSubTab: 'withdrawals',
    redirectNotice: 'Use Withdrawal Operations to preserve approval & reserved-fund safeguards.',
  },
  {
    key: 'OTHER_EXPENSE',
    label: 'Other Expense',
    description: 'Other legitimate outgoing movement with a documented reason.',
  },
];
