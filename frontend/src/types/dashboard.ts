export interface UserProfileData {
  discordId: string;
  username: string;
  displayName: string | null;
  roles: string[];
  advertiserRank?: string | null;
  registrationStatus: string;
  registrationCategory?: string | null;
  approvedGames: {
    gameSlug: string;
    gameName: string;
    approvalType: string;
  }[];
  createdAt: string;
}

export interface WalletOverviewData {
  availableCents: number;
  availableUsd: string;
  pendingWithdrawalsCents?: number;
  pendingWithdrawalsUsd?: string;
  pendingWithdrawalsCount?: number;
  inActiveOrdersCents?: number;
  inActiveOrdersUsd?: string;
  inActiveOrdersCount?: number;
  totalEarningsCents?: number;
  totalEarningsUsd?: string;
  reservedCents: number;
  reservedUsd: string;
  pendingEarningsCents: number;
  pendingEarningsUsd: string;
  confirmedEarningsCents: number;
  confirmedEarningsUsd: string;
  paidCents: number;
  paidUsd: string;
  totalPaidCents?: number;
  totalPaidUsd?: string;
  refundedCents: number;
  refundedUsd: string;
  totalHeldCents: number;
  totalHeldUsd: string;
  lifetimeEarnedCents: number;
  lifetimeEarnedUsd: string;
  eligibleWithdrawalCents: number;
  eligibleWithdrawalUsd: string;
}

export interface EarningsChartPoint {
  date: string;
  label: string;
  amountCents: number;
  amountUsd: string;
  orderCount: number;
}

export interface EarningsOverviewChartData {
  range: '7d' | '30d' | '90d' | 'all';
  periodLabel: string;
  currentPeriodTotalCents: number;
  currentPeriodTotalUsd: string;
  previousPeriodTotalCents: number;
  previousPeriodTotalUsd: string;
  growthPercentage: string;
  growthDirection: 'up' | 'down' | 'neutral';
  points: EarningsChartPoint[];
}

export interface OrderEarningsBreakdownItem {
  orderId: number;
  orderRef: string;
  gameSlug: string;
  gameDisplayName: string;
  serviceDisplayName: string;
  assignmentRole: string;
  orderStatus: string;
  amountCents: number;
  amountUsd: string;
  earningsStage: 'released' | 'pending_escrow' | 'in_progress' | 'cancelled';
  stageLabel: string;
  date: string;
}

export interface DashboardActiveOrder {
  id: number;
  orderRef: string;
  gameSlug: string;
  gameDisplayName: string;
  serviceDisplayName: string;
  orderMode: string; // 'pilot' | 'non_pilot'
  status: string;
  userRelation: 'booster' | 'customer' | 'advertiser' | 'creator';
  assignmentRole: string | null;
  assignmentStatus: string | null;
  payoutCents: number;
  payoutUsd: string;
  channelUrl: string | null;
  runsCount: number;
  completedRunsCount: number;
  createdAt: string;
}

export interface DashboardHistoricalOrder {
  id: number;
  orderRef: string;
  gameSlug: string;
  gameDisplayName: string;
  serviceDisplayName: string;
  orderMode: string;
  status: string;
  userRelation: 'booster' | 'customer' | 'advertiser' | 'creator';
  amountCents: number;
  amountUsd: string;
  currency: string;
  completedAt: string | null;
  createdAt: string;
}

export interface DashboardTransaction {
  id: number;
  entryRef: string;
  entryType: string;
  direction: 'CREDIT' | 'DEBIT';
  amountCents: number;
  amountUsd: string;
  balanceAfterAvailableCents: number | null;
  balanceAfterAvailableUsd: string | null;
  balanceAfterReservedCents: number | null;
  balanceAfterReservedUsd: string | null;
  description: string | null;
  orderRef: string | null;
  createdAt: string;
}

export interface DashboardOverviewResponse {
  success: boolean;
  profile: UserProfileData;
  wallet: WalletOverviewData;
  activeOrders: DashboardActiveOrder[];
  earningsChart?: EarningsOverviewChartData;
  orderEarningsBreakdown?: OrderEarningsBreakdownItem[];
  counts: {
    activeOrdersCount: number;
    completedOrdersCount: number;
    totalTransactionsCount: number;
  };
}

export interface DashboardOrdersHistoryResponse {
  success: boolean;
  orders: DashboardHistoricalOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface DashboardTransactionsResponse {
  success: boolean;
  transactions: DashboardTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface DashboardUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: string;
  roleBadge: string;
  vendorTier: string;
  email: string;
  discordTag: string;
  memberSince: string;
}

export interface KpiCardData {
  id: string;
  title: string;
  amount: string;
  amountCents: number;
  statusText?: string;
  description: string;
  trendText?: string;
  trendPositive?: boolean | null;
  accentColor: string;
  iconName: 'wallet' | 'gamepad' | 'clock' | 'trending-up';
}

export interface ChartDataPoint {
  date: string;
  label: string;
  amount: number;
  amountFormatted: string;
  ordersCount: number;
}

export interface ChartRangeDataset {
  periodLabel: string;
  totalEarnings: string;
  growthPercentage: string;
  growthPositive: boolean;
  points: ChartDataPoint[];
}

export interface ActiveOrder {
  id: number;
  orderRef: string;
  game: string;
  gameSlug: 'wow' | 'diablo4' | 'poe2' | 'tarkov';
  serviceTitle: string;
  status: 'In Progress' | 'Assigned' | 'Pending Review' | 'Completed';
  statusColor: string;
  remainingTime: string;
  earnings: string;
  earningsCents: number;
  role: string;
  discordChannel: string;
  discordUrl: string;
  customerName: string;
  notes: string;
  progressPercentage: number;
  createdAt: string;
}

export interface RecentActivityItem {
  id: number;
  type: 'order_completed' | 'withdrawal_pending' | 'order_payment' | 'kyc_verified' | 'system_alert';
  title: string;
  description: string;
  timestamp: string;
  amount: string | null;
  status: 'success' | 'warning' | 'info' | 'error';
  statusColor: string;
}

export interface DashboardNotification {
  id: number;
  title: string;
  message: string;
  timeAgo: string;
  read: boolean;
  type: 'order' | 'finance' | 'system';
}

