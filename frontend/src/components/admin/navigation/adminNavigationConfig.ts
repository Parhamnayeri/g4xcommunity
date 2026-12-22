import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  ClipboardList,
  Coins,
  CreditCard,
  Gamepad2,
  Layers,
  MessageSquare,
  Package,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AdminTab } from '../../../pages/AdminPage';

export type AdminNavGroupId =
  | 'operations'
  | 'finance-exchange'
  | 'governance-access';

export type AdminNavIconComponent = LucideIcon;

export interface AdminNavItemConfig {
  key: AdminTab;
  label: string;
  icon: AdminNavIconComponent;
}

export interface AdminNavGroupConfig {
  id: AdminNavGroupId;
  code: string;
  title: string;
  description: string;
  icon: AdminNavIconComponent;
  items: AdminNavItemConfig[];
}

export const ADMIN_NAVIGATION_GROUPS: AdminNavGroupConfig[] = [
  {
    id: 'operations',
    code: '01',
    title: 'Operations',
    description: 'Manage daily platform overview, orders, users, applications, games, and Discord channels.',
    icon: Layers,
    items: [
      { key: 'overview', label: 'Overview & KPIs', icon: BarChart3 },
      { key: 'orders', label: 'Order Workspace', icon: Package },
      { key: 'users', label: 'User Management', icon: Users },
      { key: 'applications', label: 'Member Applications', icon: ClipboardList },
      { key: 'games', label: 'Games & Services', icon: Gamepad2 },
      { key: 'discord', label: 'Discord Channels', icon: MessageSquare },
    ],
  },
  {
    id: 'finance-exchange',
    code: '02',
    title: 'Financial Queues & Exchange',
    description: 'Review manual IRT deposit proofs, withdrawal queues, and exchange marketplace oversight.',
    icon: Coins,
    items: [
      { key: 'deposits', label: 'Manual IRT Deposits', icon: CreditCard },
      { key: 'withdrawals', label: 'Withdrawal Queue', icon: Banknote },
      { key: 'exchange', label: 'Marketplace Oversight', icon: ArrowLeftRight },
    ],
  },
  {
    id: 'governance-access',
    code: '03',
    title: 'Governance & Access',
    description: 'Inspect immutable admin audit logs and platform role-based permission matrices.',
    icon: ShieldCheck,
    items: [
      { key: 'audit', label: 'Audit Trail', icon: ScrollText },
      { key: 'roles', label: 'Role & Permissions', icon: ShieldCheck },
    ],
  },
];

export function findAdminNavigationMatch(tab: AdminTab): {
  group: AdminNavGroupConfig;
  item: AdminNavItemConfig;
} {
  for (const group of ADMIN_NAVIGATION_GROUPS) {
    const found = group.items.find((item) => item.key === tab);
    if (found) {
      return { group, item: found };
    }
  }
  return {
    group: ADMIN_NAVIGATION_GROUPS[0],
    item: ADMIN_NAVIGATION_GROUPS[0].items[0],
  };
}
