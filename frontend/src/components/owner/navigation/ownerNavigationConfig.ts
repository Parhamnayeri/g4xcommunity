import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Banknote,
  ClipboardList,
  Coins,
  CreditCard,
  DatabaseBackup,
  Gamepad2,
  HardDrive,
  Landmark,
  Layers,
  Lock,
  MessageSquare,
  Package,
  Scale,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { OwnerTab } from '../../../pages/OwnerPage';

export type OwnerNavGroupId =
  | 'operations'
  | 'finance-treasury'
  | 'governance-security'
  | 'platform-recovery';

export type OwnerNavIconComponent = LucideIcon;

export interface OwnerNavItemConfig {
  key: OwnerTab;
  label: string;
  icon: OwnerNavIconComponent;
}

export interface OwnerNavGroupConfig {
  id: OwnerNavGroupId;
  code: string;
  title: string;
  description: string;
  icon: OwnerNavIconComponent;
  items: OwnerNavItemConfig[];
}

export const OWNER_NAVIGATION_GROUPS: OwnerNavGroupConfig[] = [
  {
    id: 'operations',
    code: '01',
    title: 'Operations',
    description: 'Manage platform operations, orders, users, applications, games, and community channels.',
    icon: Layers,
    items: [
      { key: 'overview', label: 'Executive Overview', icon: Landmark },
      { key: 'orders', label: 'Order Workspace', icon: Package },
      { key: 'users', label: 'User Management', icon: Users },
      { key: 'applications', label: 'Member Applications', icon: ClipboardList },
      { key: 'games', label: 'Games & Services', icon: Gamepad2 },
      { key: 'discord', label: 'Discord Channels', icon: MessageSquare },
    ],
  },
  {
    id: 'finance-treasury',
    code: '02',
    title: 'Finance & Treasury',
    description: 'Manage financial operations, exchange services, deposits, withdrawals, accounts, and treasury configuration.',
    icon: Coins,
    items: [
      { key: 'exchange', label: 'Exchange Management (Games & Currencies)', icon: ArrowLeftRight },
      { key: 'finance', label: 'Financial Management', icon: Wallet },
      { key: 'deposits', label: 'Manual IRT Deposits', icon: CreditCard },
      { key: 'withdrawals', label: 'Withdrawal Queue', icon: Banknote },
      { key: 'config', label: 'Financial Configuration', icon: SlidersHorizontal },
      { key: 'ledgers', label: 'Wallets & Ledgers', icon: TrendingUp },
    ],
  },
  {
    id: 'governance-security',
    code: '03',
    title: 'Governance & Security',
    description: 'Manage platform policies, security controls, feature gates, and audit monitoring.',
    icon: ShieldCheck,
    items: [
      { key: 'rules', label: 'Rules & Policies', icon: Scale },
      { key: 'gates', label: 'Feature Gates Status', icon: Lock },
      { key: 'audit', label: 'Executive Audit Logs', icon: ScrollText },
      { key: 'security', label: 'Security & Health', icon: ShieldCheck },
    ],
  },
  {
    id: 'platform-recovery',
    code: '04',
    title: 'Platform & Recovery',
    description: 'Manage platform backup and recovery operations.',
    icon: DatabaseBackup,
    items: [
      { key: 'backups', label: 'Drive Backups & Recovery', icon: HardDrive },
    ],
  },
];

export function findOwnerNavigationMatch(tab: OwnerTab): {
  group: OwnerNavGroupConfig;
  item: OwnerNavItemConfig;
} {
  for (const group of OWNER_NAVIGATION_GROUPS) {
    const item = group.items.find((entry) => entry.key === tab);
    if (item) {
      return { group, item };
    }
  }
  return {
    group: OWNER_NAVIGATION_GROUPS[0],
    item: OWNER_NAVIGATION_GROUPS[0].items[0],
  };
}
