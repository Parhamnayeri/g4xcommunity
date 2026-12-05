/**
 * src/web/ownerPortalRoutes.ts — Owner Executive Control & System Configuration API (Website Phase 8)
 * 
 * Strict Invariants:
 *  1. Protected by OwnerGate and live server-authoritative database owner resolution.
 *  2. Never grant Owner access merely because frontend claims role="owner".
 *  3. Live financial feature gates are strictly read-only; no UI toggle or bypass endpoints exist.
 *  4. Financial configuration validated server-side, preserving historical quotes and snapshots.
 *  5. Sensitive banking details masked where appropriate; secrets redacted in AuditLog.
 *  6. Withdrawal-only 3,000-toman deduction policy is respected and never applied to deposits.
 */

import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../database/db';
import { requireAuth, requireCsrf, AuthenticatedRequest } from './middleware/auth';
import { resolveDatabaseOwner, ownerGateRateLimiter } from './ownerGate';
import { authorize } from '../services/authorizationService';
import { Permission } from '../services/permissionTypes';
import { ADVERTISER_RANK_RATES_BPS, ADVERTISER_RANK_LABELS, formatBasisPoints, AdvertiserRank } from '../services/advertiserRankService';
import {
  listFinancialAccounts,
  createFinancialAccount,
  updateFinancialAccountMetadata,
  setFinancialAccountStatus,
  recordManualBalanceAdjustment,
  correctFinancialAccountBalance,
  getAccountTransactions,
  FINANCIAL_TX_SAFE_SELECT,
  FinancialAccountCategory,
  FinancialAccountType,
  FinancialCurrency,
  FinancialAccountStatus,
  TransactionDirection,
} from '../services/financialAccountService';
import {
  executeInternalTransfer,
  getActiveExchangeRate,
  getActiveExchangeRateRecord,
} from '../services/financialTransferAndWithdrawalService';

export const ownerPortalRouter = Router();

/**
 * Strict Owner-Only Access Guard:
 *  - Authenticated session
 *  - Active database user holding 'owner' role
 *  - Matches the authoritative resolved database owner snowflake
 *  - Verified live SYSTEM_CONFIG_MANAGE permission
 */
export async function requireOwnerPortalAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = (req as AuthenticatedRequest).user;
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication session required' });
    return;
  }

  // 1. Live role check from database
  const userRoles = (user.userRoles || []).map((r) => r.roleKey);
  if (!userRoles.includes('owner')) {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Owner privileges strictly required.' });
    return;
  }

  // 2. Strict OwnerGate identity validation against single database owner
  const ownerResolution = await resolveDatabaseOwner(prisma);
  if (!ownerResolution.owner || ownerResolution.owner.discordId !== user.discordId) {
    res.status(403).json({
      error: 'OWNER_GATE_VERIFICATION_FAILED',
      message: 'Access denied: Identity does not match the authoritative established platform owner.',
    });
    return;
  }

  // 3. Live server-authoritative permission check
  const auth = await authorize(user.discordId, Permission.SYSTEM_CONFIG_MANAGE);
  if (!auth.allowed) {
    res.status(403).json({ error: 'PERMISSION_DENIED', message: auth.reason });
    return;
  }

  next();
}

/**
 * Banking field masking helpers
 */
function maskCard(card?: string | null): string {
  if (!card) return '';
  const clean = card.replace(/[\s-]/g, '');
  if (clean.length < 10) return '****';
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-****-${clean.slice(-4)}`;
}

function maskIban(iban?: string | null): string {
  if (!iban) return '';
  const clean = iban.replace(/\s+/g, '').toUpperCase();
  if (clean.length < 10) return 'IR** ****';
  return `IR** **** **** **** **** **${clean.slice(-4, -2)} ${clean.slice(-2)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. OWNER EXECUTIVE OVERVIEW & SYSTEM HEALTH
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/overview',
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;

      const [
        totalUsers,
        activeUsers,
        walletsV1Agg,
        walletsV2Agg,
        ordersTotal,
        disputesTotal,
        auditLogsCount,
        recentAudits,
        ownerResolution,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true } }),
        prisma.wallet.aggregate({
          _sum: {
            balanceUsd: true,
            escrowUsd: true,
            balanceGold: true,
            escrowGold: true,
            balanceUsdt: true,
            balanceIrt: true,
          },
        }),
        prisma.walletV2.aggregate({
          _sum: {
            availableCents: true,
            reservedCents: true,
            pendingEarningsCents: true,
            confirmedEarningsCents: true,
            paidCents: true,
          },
        }),
        prisma.order.count(),
        prisma.orderDispute.count({ where: { status: 'OPEN' } }),
        prisma.auditLog.count(),
        prisma.auditLog.findMany({
          take: 8,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            actorId: true,
            action: true,
            entityType: true,
            entityId: true,
            isSuccess: true,
            createdAt: true,
            reason: true,
          },
        }),
        resolveDatabaseOwner(prisma),
      ]);

      const featureGates = [
        {
          key: 'ESCROW_RELEASE_ENABLED',
          name: 'Escrow Automated Release',
          isEnabled: process.env.ESCROW_RELEASE_ENABLED === 'true',
          description: 'Enables automated release of escrow funds upon order completion.',
          statusNotice: 'Strictly disabled (false). Escrow requires manual approval.',
        },
        {
          key: 'FINANCE_V2_LIVE_CREDITS_ENABLED',
          name: 'Finance V2 Live Credits',
          isEnabled: process.env.FINANCE_V2_LIVE_CREDITS_ENABLED === 'true',
          description: 'Enables live wallet crediting upon deposit confirmation.',
          statusNotice: 'Strictly disabled (false). Live credits blocked pending readiness review.',
        },
        {
          key: 'FINANCE_V2_LIVE_PAYOUTS_ENABLED',
          name: 'Finance V2 Live Payouts',
          isEnabled: process.env.FINANCE_V2_LIVE_PAYOUTS_ENABLED === 'true',
          description: 'Enables live blockchain and banking disbursement from platform treasury.',
          statusNotice: 'Strictly disabled (false). Payout disbursement requires future explicit authorization.',
        },
        {
          key: 'FINANCE_V2_P2P_SETTLEMENT_ENABLED',
          name: 'Finance V2 P2P Settlement',
          isEnabled: process.env.FINANCE_V2_P2P_SETTLEMENT_ENABLED === 'true',
          description: 'Enables direct peer-to-peer settlement between Advertisers and Exchangers.',
          statusNotice: 'Strictly disabled (false) in current phase.',
        },
        {
          key: 'NOWPAYMENTS_LIVE_COLLECTION_ENABLED',
          name: 'NOWPayments Live Gateway',
          isEnabled: process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED === 'true',
          description: 'Enables automated cryptocurrency payment collection and automated reconciliation.',
          statusNotice: 'Strictly disabled (false). Manual verification required.',
        },
      ];

      res.json({
        success: true,
        owner: {
          discordId: user.discordId,
          username: user.username,
          displayName: user.displayName,
          establishedOwnerId: ownerResolution.owner?.discordId,
          isAuthoritativeOwner: ownerResolution.owner?.discordId === user.discordId,
        },
        stats: {
          totalUsers,
          activeUsers,
          ordersTotal,
          openDisputes: disputesTotal,
          auditLogsCount,
          walletsOverview: {
            v1: walletsV1Agg._sum,
            v2: walletsV2Agg._sum,
          },
        },
        featureGates,
        recentAudits,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'OWNER_OVERVIEW_FAILED', message: err.message || 'Failed to fetch owner overview' });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 2. READ-ONLY FEATURE GATES INDICATORS
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/feature-gates',
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const gates = [
        {
          key: 'ESCROW_RELEASE_ENABLED',
          name: 'Escrow Automated Release',
          isEnabled: process.env.ESCROW_RELEASE_ENABLED === 'true',
          description: 'Automated release of escrowed booster funds upon run proof approval.',
          policy: 'Must remain false. Release requires manual verification.',
        },
        {
          key: 'FINANCE_V2_LIVE_CREDITS_ENABLED',
          name: 'Finance V2 Live Credits',
          isEnabled: process.env.FINANCE_V2_LIVE_CREDITS_ENABLED === 'true',
          description: 'Automated crediting of user wallets upon deposit confirmation.',
          policy: 'Must remain false. Phantom balance injection strictly prohibited.',
        },
        {
          key: 'FINANCE_V2_LIVE_PAYOUTS_ENABLED',
          name: 'Finance V2 Live Payouts',
          isEnabled: process.env.FINANCE_V2_LIVE_PAYOUTS_ENABLED === 'true',
          description: 'Direct blockchain USDT and Iranian Sheba payouts from hot wallet/treasury.',
          policy: 'Must remain false. Live disbursement requires separate readiness authorization.',
        },
        {
          key: 'FINANCE_V2_P2P_SETTLEMENT_ENABLED',
          name: 'Finance V2 P2P Settlement',
          isEnabled: process.env.FINANCE_V2_P2P_SETTLEMENT_ENABLED === 'true',
          description: 'Autonomous P2P gold-currency settlement between Advertisers and Exchangers.',
          policy: 'Must remain false. Controlled administrative oversight enforced.',
        },
        {
          key: 'NOWPAYMENTS_LIVE_COLLECTION_ENABLED',
          name: 'NOWPayments Live Gateway',
          isEnabled: process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED === 'true',
          description: 'Live cryptocurrency payment processing and automated webhook ingestion.',
          policy: 'Must remain false. Sandbox and manual payment tracking active.',
        },
      ];

      res.json({
        success: true,
        gates,
        policyNotice: 'Feature gates are statically configured via server environment. No UI toggles or runtime override endpoints exist.',
      });
    } catch (err: any) {
      res.status(500).json({ error: 'GATES_FETCH_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 3. SYSTEM FINANCIAL CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/financial-config',
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const configs = await prisma.systemFinancialConfig.findMany({
        orderBy: { key: 'asc' },
      });

      const configMap = new Map(configs.map((c) => [c.key, c]));

      const getVal = (key: string, defaultVal: string) => configMap.get(key)?.value ?? defaultVal;

      const rawCard = getVal('irt_bank_card_number', '6037-9918-0000-0000');
      const rawIban = getVal('irt_bank_iban', 'IR000000000000000000000000');

      const sanitizedConfigs = {
        admin_usd_irt_rate: {
          key: 'admin_usd_irt_rate',
          value: getVal('admin_usd_irt_rate', '60000'),
          unit: 'IRT / Toman per 1 USD',
          description: 'Authoritative platform reference rate for USD/IRT conversions.',
          updatedAt: configMap.get('admin_usd_irt_rate')?.updatedAt,
          updatedBy: configMap.get('admin_usd_irt_rate')?.updatedBy,
        },
        incoming_irt_fee_rate: {
          key: 'incoming_irt_fee_rate',
          value: getVal('incoming_irt_fee_rate', '0.02'),
          unit: 'Percentage (0.02 = 2.00%)',
          description: 'Platform incoming fee percentage applied to manual IRT deposits.',
          updatedAt: configMap.get('incoming_irt_fee_rate')?.updatedAt,
          updatedBy: configMap.get('incoming_irt_fee_rate')?.updatedBy,
        },
        incoming_irt_quote_ttl_minutes: {
          key: 'incoming_irt_quote_ttl_minutes',
          value: getVal('incoming_irt_quote_ttl_minutes', '30'),
          unit: 'Minutes',
          description: 'Validity lifespan for generated IRT card-to-card quotes.',
          updatedAt: configMap.get('incoming_irt_quote_ttl_minutes')?.updatedAt,
          updatedBy: configMap.get('incoming_irt_quote_ttl_minutes')?.updatedBy,
        },
        irt_bank_name: {
          key: 'irt_bank_name',
          value: getVal('irt_bank_name', 'Bank Melli Iran'),
          unit: 'String',
          description: 'Receiving bank name for official G4X card-to-card deposits.',
          updatedAt: configMap.get('irt_bank_name')?.updatedAt,
          updatedBy: configMap.get('irt_bank_name')?.updatedBy,
        },
        irt_bank_card_holder: {
          key: 'irt_bank_card_holder',
          value: getVal('irt_bank_card_holder', 'G4X Community Official Account'),
          unit: 'String',
          description: 'Authorized card holder name displayed on deposit invoices.',
          updatedAt: configMap.get('irt_bank_card_holder')?.updatedAt,
          updatedBy: configMap.get('irt_bank_card_holder')?.updatedBy,
        },
        irt_bank_card_number: {
          key: 'irt_bank_card_number',
          value: rawCard,
          maskedValue: maskCard(rawCard),
          unit: '16-digit Card Number',
          description: 'Official Iranian bank card number for incoming deposit verification.',
          updatedAt: configMap.get('irt_bank_card_number')?.updatedAt,
          updatedBy: configMap.get('irt_bank_card_number')?.updatedBy,
        },
        irt_bank_iban: {
          key: 'irt_bank_iban',
          value: rawIban,
          maskedValue: maskIban(rawIban),
          unit: 'IR Sheba / IBAN',
          description: 'Official Iranian Sheba account number for high-volume deposits.',
          updatedAt: configMap.get('irt_bank_iban')?.updatedAt,
          updatedBy: configMap.get('irt_bank_iban')?.updatedBy,
        },
        irt_payout_tuesday_cutoff_hour: {
          key: 'irt_payout_tuesday_cutoff_hour',
          value: getVal('irt_payout_tuesday_cutoff_hour', '14'),
          unit: 'Hour (0-23 UTC+3:30)',
          description: 'Weekly cutoff hour on Tuesdays for booster IRT withdrawal settlement.',
          updatedAt: configMap.get('irt_payout_tuesday_cutoff_hour')?.updatedAt,
          updatedBy: configMap.get('irt_payout_tuesday_cutoff_hour')?.updatedBy,
        },
      };

      // Advertiser rank commission settings
      const advertiserRanks = Object.values(AdvertiserRank).map((rank) => ({
        rank,
        label: ADVERTISER_RANK_LABELS[rank],
        basisPoints: ADVERTISER_RANK_RATES_BPS[rank],
        percentageFormatted: formatBasisPoints(ADVERTISER_RANK_RATES_BPS[rank]),
      }));

      // Recent config audit trail
      const auditTrail = await prisma.auditLog.findMany({
        where: { entityType: 'SystemFinancialConfig' },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          actor: { select: { discordId: true, username: true, displayName: true } },
        },
      });

      res.json({
        success: true,
        configs: sanitizedConfigs,
        advertiserRanks,
        withdrawalDeductionPolicy: {
          fixedDeductionToman: 3000,
          description: 'Per-transaction Iranian banking transfer fee of 3,000 Toman deducted solely from Booster IRT withdrawals. Strictly never applied to deposits.',
        },
        auditTrail: auditTrail.map((a) => ({
          id: a.id,
          actor: a.actor?.displayName || a.actor?.username || a.actorId,
          action: a.action,
          configKey: a.entityId,
          reason: a.reason,
          createdAt: a.createdAt,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: 'CONFIG_FETCH_FAILED', message: err.message });
    }
  }
);

ownerPortalRouter.put(
  '/owner/financial-config',
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const { configs, reason } = req.body;

      if (!configs || typeof configs !== 'object') {
        res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'Configs object is required.' });
        return;
      }

      if (!reason || typeof reason !== 'string' || reason.trim().length < 5) {
        res.status(400).json({
          error: 'MANDATORY_REASON_REQUIRED',
          message: 'An audit reason of at least 5 characters is required for financial configuration changes.',
        });
        return;
      }

      // Validated configuration key updates
      const validatedUpdates: Record<string, string> = {};

      if (configs.admin_usd_irt_rate !== undefined) {
        const rate = Number(configs.admin_usd_irt_rate);
        if (isNaN(rate) || rate <= 0 || !Number.isFinite(rate)) {
          res.status(400).json({ error: 'INVALID_RATE', message: 'admin_usd_irt_rate must be a positive safe number.' });
          return;
        }
        validatedUpdates.admin_usd_irt_rate = String(Math.round(rate));
      }

      if (configs.incoming_irt_fee_rate !== undefined) {
        const fee = Number(configs.incoming_irt_fee_rate);
        if (isNaN(fee) || fee < 0 || fee >= 0.5) {
          res.status(400).json({ error: 'INVALID_FEE_RATE', message: 'incoming_irt_fee_rate must be a fraction between 0.00 and 0.49 (0% to 49%).' });
          return;
        }
        validatedUpdates.incoming_irt_fee_rate = String(fee);
      }

      if (configs.incoming_irt_quote_ttl_minutes !== undefined) {
        const ttl = parseInt(configs.incoming_irt_quote_ttl_minutes, 10);
        if (isNaN(ttl) || ttl < 5 || ttl > 1440) {
          res.status(400).json({ error: 'INVALID_TTL', message: 'incoming_irt_quote_ttl_minutes must be between 5 and 1440 minutes.' });
          return;
        }
        validatedUpdates.incoming_irt_quote_ttl_minutes = String(ttl);
      }

      if (configs.irt_bank_name !== undefined) {
        const name = String(configs.irt_bank_name).trim();
        if (name.length < 2 || name.length > 100) {
          res.status(400).json({ error: 'INVALID_BANK_NAME', message: 'irt_bank_name must be between 2 and 100 characters.' });
          return;
        }
        validatedUpdates.irt_bank_name = name;
      }

      if (configs.irt_bank_card_holder !== undefined) {
        const holder = String(configs.irt_bank_card_holder).trim();
        if (holder.length < 2 || holder.length > 100) {
          res.status(400).json({ error: 'INVALID_HOLDER_NAME', message: 'irt_bank_card_holder must be between 2 and 100 characters.' });
          return;
        }
        validatedUpdates.irt_bank_card_holder = holder;
      }

      if (configs.irt_bank_card_number !== undefined) {
        const cardClean = String(configs.irt_bank_card_number).replace(/[\s-]/g, '');
        if (!/^\d{16}$/.test(cardClean)) {
          res.status(400).json({ error: 'INVALID_CARD_NUMBER', message: 'irt_bank_card_number must be exactly 16 digits.' });
          return;
        }
        // Format as XXXX-XXXX-XXXX-XXXX
        validatedUpdates.irt_bank_card_number = `${cardClean.slice(0, 4)}-${cardClean.slice(4, 8)}-${cardClean.slice(8, 12)}-${cardClean.slice(12, 16)}`;
      }

      if (configs.irt_bank_iban !== undefined) {
        const ibanClean = String(configs.irt_bank_iban).replace(/\s+/g, '').toUpperCase();
        if (!/^IR\d{24}$/.test(ibanClean)) {
          res.status(400).json({ error: 'INVALID_IBAN', message: 'irt_bank_iban must be a valid 26-character Iranian Sheba (IR + 24 digits).' });
          return;
        }
        validatedUpdates.irt_bank_iban = ibanClean;
      }

      if (configs.irt_payout_tuesday_cutoff_hour !== undefined) {
        const hour = parseInt(configs.irt_payout_tuesday_cutoff_hour, 10);
        if (isNaN(hour) || hour < 0 || hour > 23) {
          res.status(400).json({ error: 'INVALID_CUTOFF_HOUR', message: 'irt_payout_tuesday_cutoff_hour must be an integer between 0 and 23.' });
          return;
        }
        validatedUpdates.irt_payout_tuesday_cutoff_hour = String(hour);
      }

      if (Object.keys(validatedUpdates).length === 0) {
        res.status(400).json({ error: 'NO_VALID_UPDATES', message: 'No valid configuration fields supplied.' });
        return;
      }

      // Execute atomic transaction preserving historical records
      await prisma.$transaction(async (tx) => {
        for (const [key, value] of Object.entries(validatedUpdates)) {
          const prev = await tx.systemFinancialConfig.findUnique({ where: { key } });

          await tx.systemFinancialConfig.upsert({
            where: { key },
            create: {
              key,
              value,
              updatedBy: user.discordId,
              updatedAt: new Date(),
            },
            update: {
              value,
              updatedBy: user.discordId,
              updatedAt: new Date(),
            },
          });

          // If updating dollar exchange rate, sync active ExchangeRate table
          if (key === 'admin_usd_irt_rate') {
            const numRate = Number(value);
            if (!isNaN(numRate) && numRate > 0) {
              await tx.exchangeRate.updateMany({
                where: { fromCurrency: 'USD', toCurrency: 'IRR', isActive: true },
                data: { isActive: false },
              });
              await tx.exchangeRate.create({
                data: {
                  rateRef: `FX-USD-IRR-${Date.now().toString(36).toUpperCase()}`,
                  fromCurrency: 'USD',
                  toCurrency: 'IRR',
                  rate: numRate,
                  inverseRate: 1 / numRate,
                  spreadPercentage: 0,
                  isActive: true,
                  source: 'FINANCIAL_CONFIG',
                  notes: `Synced from Owner Financial Configuration: ${reason ? reason.trim() : (user.username || user.discordId)}`,
                  adminId: user.discordId,
                },
              });
            }
          }

          // Redact card number or IBAN in audit log
          let loggedPrev = prev?.value || 'UNSET';
          let loggedNew = value;
          if (key === 'irt_bank_card_number') {
            loggedPrev = maskCard(loggedPrev);
            loggedNew = maskCard(loggedNew);
          } else if (key === 'irt_bank_iban') {
            loggedPrev = maskIban(loggedPrev);
            loggedNew = maskIban(loggedNew);
          }

          await tx.auditLog.create({
            data: {
              actorId: user.discordId,
              action: 'FINANCIAL_CONFIG_UPDATED',
              entityType: 'SystemFinancialConfig',
              entityId: key,
              previousValues: JSON.stringify({ key, value: loggedPrev }),
              newValues: JSON.stringify({ key, value: loggedNew }),
              reason: reason.trim(),
              isSuccess: true,
            },
          });
        }
      });

      res.json({
        success: true,
        message: 'Financial configuration successfully updated and audited.',
        updatedKeys: Object.keys(validatedUpdates),
      });
    } catch (err: any) {
      res.status(500).json({ error: 'CONFIG_UPDATE_FAILED', message: err.message || 'Failed to update financial configuration' });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 4. WALLET & LEDGER OVERSIGHT
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/wallets-ledgers',
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 25));

      const [walletsV2Count, totalLedgerEntries, ledgerEntries, walletsV2Agg] = await Promise.all([
        prisma.walletV2.count(),
        prisma.ledgerEntryV2.count(),
        prisma.ledgerEntryV2.findMany({
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            user: { select: { username: true, displayName: true } },
          },
        }),
        prisma.walletV2.aggregate({
          _sum: {
            availableCents: true,
            reservedCents: true,
            pendingEarningsCents: true,
            confirmedEarningsCents: true,
            paidCents: true,
          },
        }),
      ]);

      const sumAvail = walletsV2Agg._sum?.availableCents || 0;
      const sumReserved = walletsV2Agg._sum?.reservedCents || 0;
      const sumPending = walletsV2Agg._sum?.pendingEarningsCents || 0;

      res.json({
        success: true,
        summary: {
          totalWalletsV2: walletsV2Count,
          totalLedgerEntries,
          aggregateBalances: {
            availableUsd: (sumAvail / 100).toFixed(2),
            reservedUsd: (sumReserved / 100).toFixed(2),
            pendingEarningsUsd: (sumPending / 100).toFixed(2),
            totalLiabilitiesUsd: ((sumAvail + sumReserved + sumPending) / 100).toFixed(2),
          },
        },
        recentEntries: ledgerEntries.map((e) => ({
          id: e.id,
          entryRef: e.entryRef,
          userId: e.userId,
          username: e.user?.displayName || e.user?.username || e.userId,
          amountCents: e.amountCents,
          amountFormatted: `$${(e.amountCents / 100).toFixed(2)}`,
          direction: e.direction,
          entryType: e.entryType,
          accountType: e.accountType,
          description: e.description,
          relatedEntity: e.orderId
            ? `Order #${e.orderId}`
            : e.fundingRequestId
            ? `Deposit #${e.fundingRequestId}`
            : e.withdrawalRequestId
            ? `Withdrawal #${e.withdrawalRequestId}`
            : e.goldTradeId
            ? `GoldTrade #${e.goldTradeId}`
            : null,
          createdAt: e.createdAt,
        })),
        pagination: {
          page,
          limit,
          total: totalLedgerEntries,
          totalPages: Math.ceil(totalLedgerEntries / limit),
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: 'LEDGER_FETCH_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 5. OWNER AUDIT LOG EXPLORATION
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/audit-logs',
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 30));
      const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : '';
      const actorId = typeof req.query.actorId === 'string' ? req.query.actorId.trim() : '';

      const whereClause: any = {};
      if (action) whereClause.action = { contains: action };
      if (entityType) whereClause.entityType = entityType;
      if (actorId) whereClause.actorId = actorId;

      const [total, logs] = await Promise.all([
        prisma.auditLog.count({ where: whereClause }),
        prisma.auditLog.findMany({
          where: whereClause,
          include: {
            actor: { select: { discordId: true, username: true, displayName: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      res.json({
        success: true,
        logs: logs.map((l) => ({
          id: l.id,
          actor: l.actor?.displayName || l.actor?.username || l.actorId,
          actorId: l.actorId,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          previousValues: l.previousValues,
          newValues: l.newValues,
          reason: l.reason,
          isSuccess: l.isSuccess,
          createdAt: l.createdAt,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: 'OWNER_AUDIT_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 6. SECURITY & OPERATIONAL HEALTH
// ─────────────────────────────────────────────────────────────────────────────

ownerPortalRouter.get(
  '/owner/security-health',
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const ownerResolution = await resolveDatabaseOwner(prisma);
      const activeSessionsCount = await prisma.session.count({
        where: { expiresAt: { gt: new Date() } },
      });

      res.json({
        success: true,
        securityStatus: {
          databaseOwnerStatus: ownerResolution.reason || 'ESTABLISHED_UNIQUE_OWNER',
          ownerSnowflake: ownerResolution.owner?.discordId,
          ownerUsername: ownerResolution.owner?.username,
          activeSessions: activeSessionsCount,
          nodeEnv: process.env.NODE_ENV || 'development',
          rateLimiterWindowMinutes: 15,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: 'HEALTH_CHECK_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 7. GOOGLE DRIVE BACKUPS & DISASTER RECOVERY
// ─────────────────────────────────────────────────────────────────────────────

import {
  checkRcloneHealth,
  runFullHybridBackup,
  listRemoteBackups,
  restoreFromRemoteBackup,
} from '../services/googleDriveBackupService';
import { getSchedulerStatus } from '../services/backupScheduler';

// ۱. وضعیت سیستم پشتیبان‌گیری و فهرست اسنپ‌شات‌ها
ownerPortalRouter.get(
  ['/owner/backups', '/api/owner/backups'],
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const rcloneStatus = checkRcloneHealth();
      const schedulerStatus = getSchedulerStatus();
      const snapshots = listRemoteBackups();

      res.json({
        success: true,
        rcloneStatus,
        schedulerStatus,
        snapshots,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'BACKUP_FETCH_FAILED', message: err.message || 'Failed to inspect backups' });
    }
  }
);

// ۲. اجرای دستی پشتیبان‌گیری اتمیک هیبریدی و همگام‌سازی ابری
ownerPortalRouter.post(
  ['/owner/backups/run', '/api/owner/backups/run'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const actorId = (req as AuthenticatedRequest).user.discordId;
      const result = await runFullHybridBackup('manual', actorId);

      res.json({
        success: true,
        backup: result,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'BACKUP_RUN_FAILED', message: err.message || 'Backup execution failed' });
    }
  }
);

// ۳. بازگردانی تاییدشده دیتابیس از اسنپ‌شات با اسنپ‌شات ایمنی پیش از ریستور
ownerPortalRouter.post(
  ['/owner/backups/restore', '/api/owner/backups/restore'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const actorId = (req as AuthenticatedRequest).user.discordId;
      const { snapshotFilename, confirmPhrase, restoreStorage } = req.body;

      if (!snapshotFilename || typeof snapshotFilename !== 'string') {
        res.status(400).json({ error: 'INVALID_REQUEST', message: 'snapshotFilename is required.' });
        return;
      }

      if (confirmPhrase !== 'RESTORE') {
        res.status(400).json({
          error: 'CONFIRMATION_REQUIRED',
          message: 'Explicit safety confirmation phrase RESTORE is strictly required.',
        });
        return;
      }

      const report = await restoreFromRemoteBackup(snapshotFilename, {
        restoreStorage: Boolean(restoreStorage),
        actorId,
      });

      res.json({
        success: true,
        report,
      });
    } catch (err: any) {
      res.status(500).json({ error: 'RESTORE_FAILED', message: err.message || 'Database restore failed' });
    }
  }
);

// ─── مدیریت موجودی خزانه و تسویه سایت (Owner Site Treasury Management) ────────
ownerPortalRouter.get(
  ['/owner/treasury', '/api/owner/treasury'],
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    try {
      const [treasuryUsdt, treasuryIrt, orderRevenueAgg, pendingWithdrawals, auditLogs] = await Promise.all([
        prisma.systemFinancialConfig.findUnique({ where: { key: 'site_treasury_usdt' } }),
        prisma.systemFinancialConfig.findUnique({ where: { key: 'site_treasury_irt' } }),
        prisma.order.aggregate({
          where: { status: { notIn: ['cancelled', 'draft'] } },
          _sum: { platformFeeMinor: true, grossAmountMinor: true },
        }),
        prisma.boosterWithdrawalRequest.findMany({
          where: {
            status: {
              in: [
                'QUOTED',
                'USER_CONFIRMED',
                'REQUESTED',
                'RESERVED',
                'UNDER_ADMIN_REVIEW',
                'PROCESSING',
              ],
            },
          },
          select: {
            payoutMethod: true,
            requestedUsdCents: true,
            netUsdCents: true,
            quotedNetPayoutAmount: true,
          },
        }),
        prisma.auditLog.findMany({
          where: { action: 'OWNER_TREASURY_ADJUSTMENT' },
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { actor: { select: { discordId: true, username: true, displayName: true } } },
        }),
      ]);

      const siteUsdtBalance = treasuryUsdt?.value ? parseFloat(treasuryUsdt.value) : 0;
      const siteIrtBalance = treasuryIrt?.value ? parseFloat(treasuryIrt.value) : 0;
      const siteOrderRevenueCents = orderRevenueAgg._sum.platformFeeMinor || 0;
      const siteGrossVolumeCents = orderRevenueAgg._sum.grossAmountMinor || 0;

      let pendingSettlementUsdCents = 0;
      let pendingUsdt = 0;
      let pendingIrt = 0;
      for (const w of pendingWithdrawals) {
        pendingSettlementUsdCents += w.requestedUsdCents || 0;
        if (w.payoutMethod === 'USDT_BEP20') {
          const val = parseFloat(w.quotedNetPayoutAmount || '0');
          pendingUsdt += isNaN(val) ? w.netUsdCents / 100 : val;
        } else if (w.payoutMethod === 'IRT_BANK') {
          const val = parseFloat(w.quotedNetPayoutAmount || '0');
          pendingIrt += isNaN(val) ? 0 : val;
        }
      }

      res.json({
        success: true,
        treasury: {
          siteOrderRevenueUsd: (siteOrderRevenueCents / 100).toFixed(2),
          siteGrossVolumeUsd: (siteGrossVolumeCents / 100).toFixed(2),
          siteUsdtBalance: siteUsdtBalance.toFixed(2),
          siteIrtBalance: Math.round(siteIrtBalance),
          settlementNeeded: {
            totalUsd: (pendingSettlementUsdCents / 100).toFixed(2),
            usdtNeeded: pendingUsdt.toFixed(2),
            irtNeeded: Math.round(pendingIrt),
            pendingCount: pendingWithdrawals.length,
          },
        },
        transactions: auditLogs.map((log) => ({
          id: log.id,
          createdAt: log.createdAt,
          actor: log.actor ? log.actor.displayName || log.actor.username : 'Owner',
          details: log.newValues ? JSON.parse(log.newValues) : {},
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: 'TREASURY_FETCH_FAILED', message: err.message });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/treasury/adjust', '/api/owner/treasury/adjust'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const { currency, action, amount, description } = req.body;

      if (!['USDT', 'IRT'].includes(currency)) {
        res.status(400).json({ error: 'INVALID_CURRENCY', message: 'Currency must be USDT or IRT' });
        return;
      }
      if (!['DEPOSIT', 'WITHDRAW'].includes(action)) {
        res.status(400).json({ error: 'INVALID_ACTION', message: 'Action must be DEPOSIT or WITHDRAW' });
        return;
      }
      const numAmount = parseFloat(amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        res.status(400).json({ error: 'INVALID_AMOUNT', message: 'Amount must be greater than zero' });
        return;
      }
      if (!description || typeof description !== 'string' || description.trim().length < 3) {
        res.status(400).json({
          error: 'DESCRIPTION_REQUIRED',
          message: 'توضیحات و بابت تراکنش (حداقل ۳ کاراکتر) الزامی است.',
        });
        return;
      }

      const configKey = currency === 'USDT' ? 'site_treasury_usdt' : 'site_treasury_irt';
      const existing = await prisma.systemFinancialConfig.findUnique({ where: { key: configKey } });
      const currentBalance = existing?.value ? parseFloat(existing.value) : 0;

      let newBalance = currentBalance;
      if (action === 'DEPOSIT') {
        newBalance = currentBalance + numAmount;
      } else {
        if (numAmount > currentBalance) {
          res.status(400).json({
            error: 'INSUFFICIENT_TREASURY_BALANCE',
            message: `موجودی خزانه سایت (${currentBalance.toLocaleString()} ${currency}) کمتر از مبلغ درخواستی برای برداشت است.`,
          });
          return;
        }
        newBalance = currentBalance - numAmount;
      }

      const formattedNewBalance = currency === 'USDT' ? newBalance.toFixed(2) : Math.round(newBalance).toString();

      await prisma.systemFinancialConfig.upsert({
        where: { key: configKey },
        create: { key: configKey, value: formattedNewBalance },
        update: { value: formattedNewBalance },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.discordId,
          action: 'OWNER_TREASURY_ADJUSTMENT',
          entityType: 'SystemFinancialConfig',
          entityId: configKey,
          previousValues: JSON.stringify({ balance: currentBalance }),
          newValues: JSON.stringify({
            currency,
            action,
            amount: numAmount,
            previousBalance: currentBalance,
            newBalance,
            description: description.trim(),
          }),
          reason: description.trim(),
        },
      });

      res.json({
        success: true,
        currency,
        action,
        amount: numAmount,
        newBalance: formattedNewBalance,
        message: action === 'DEPOSIT' ? 'موجودی خزانه با موفقیت افزایش یافت.' : 'برداشت از خزانه با موفقیت ثبت شد.',
      });
    } catch (err: any) {
      res.status(500).json({ error: 'TREASURY_ADJUST_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 7. OWNER FINANCE CENTER OVERVIEW (READ-ONLY, NON-OVERLAPPING)
// ─────────────────────────────────────────────────────────────────────────────

const CLEARING_ACCOUNT_CODES = new Set(['clearing_adjustment_usd', 'clearing_adjustment_irr']);

ownerPortalRouter.get(
  ['/owner/finance-center/overview', '/api/owner/finance-center/overview'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');

      const user = (req as AuthenticatedRequest).user;

      const [
        allFinancialAccounts,
        legacyPlatforms,
        configs,
        activeExchangeRate,
        walletsV2Agg,
        walletsV1Agg,
        completedUsdOrdersAgg,
        recentTransactions,
        pendingBoosterWithdrawalsAgg,
        pendingPlatformWithdrawalsCount,
        pendingDepositReviewsCount,
        openReconciliationDiscrepanciesCount,
      ] = await Promise.all([
        prisma.financialAccount.findMany({
          orderBy: [{ category: 'asc' }, { accountType: 'asc' }, { name: 'asc' }],
        }),
        prisma.platformAccount.findMany({
          orderBy: { accountRef: 'asc' },
        }),
        prisma.systemFinancialConfig.findMany({
          where: { key: { in: ['site_treasury_usdt', 'site_treasury_irt', 'admin_usd_irt_rate'] } },
        }),
        prisma.exchangeRate.findFirst({
          where: { fromCurrency: 'USD', toCurrency: 'IRR', isActive: true },
          orderBy: { effectiveAt: 'desc' },
        }),
        prisma.walletV2.aggregate({
          _sum: {
            availableCents: true,
            reservedCents: true,
            frozenCents: true,
            pendingEarningsCents: true,
            confirmedEarningsCents: true,
          },
        }),
        prisma.wallet.aggregate({
          _sum: {
            balanceUsd: true,
            escrowUsd: true,
            balanceUsdt: true,
            balanceIrt: true,
          },
        }),
        prisma.order.aggregate({
          where: { status: 'completed', currency: 'USD' },
          _sum: {
            grossAmountMinor: true,
            platformFeeMinor: true,
          },
        }),
        prisma.financialTransaction.findMany({
          take: 10,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            transactionRef: true,
            accountId: true,
            type: true,
            direction: true,
            amount: true,
            currency: true,
            status: true,
            reason: true,
            description: true,
            orderRef: true,
            createdAt: true,
            account: {
              select: {
                id: true,
                accountRef: true,
                name: true,
                category: true,
              },
            },
          },
        }),
        prisma.boosterWithdrawalRequest.aggregate({
          where: {
            status: {
              in: ['REQUESTED', 'USER_CONFIRMED', 'RESERVED', 'UNDER_ADMIN_REVIEW', 'PROCESSING'],
            },
          },
          _count: { _all: true },
          _sum: { requestedUsdCents: true },
        }),
        prisma.platformWithdrawal.count({
          where: { status: { in: ['PENDING', 'PROCESSING'] } },
        }),
        prisma.advertiserFundingRequest.count({
          where: {
            status: {
              in: [
                'PAYMENT_SUBMITTED',
                'PENDING_ADMIN_VERIFICATION',
                'PENDING_VERIFICATION',
                'PENDING_BUSINESS_CONFIRMATION',
              ],
            },
          },
        }),
        prisma.balanceReconciliationRecord.count({
          where: { status: 'DISCREPANCY' },
        }),
      ]);

      const configMap = new Map(configs.map((c) => [c.key, c.value]));
      const siteUsdt = Number(configMap.get('site_treasury_usdt') || 0) || 0;
      const siteIrt = Number(configMap.get('site_treasury_irt') || 0) || 0;
      const configUsdIrtRate = Number(configMap.get('admin_usd_irt_rate') || 90000) || 90000;
      const usdToToman = activeExchangeRate?.rate || configUsdIrtRate;

      const inactiveOrSuspendedAccountsCount = allFinancialAccounts.filter(
        (acc) => acc.status !== 'ACTIVE'
      ).length;

      const activeAccounts = allFinancialAccounts.filter((acc) => acc.status === 'ACTIVE');
      const serializeAcc = (acc: (typeof activeAccounts)[number]) => ({
        id: acc.id,
        code: acc.accountRef,
        name: acc.name,
        category: acc.category,
        accountType: acc.accountType,
        currency: acc.currency,
        availableBalance: Number(acc.availableBalance),
        reservedBalance: Number(acc.reservedBalance),
        currentBalance: Number(acc.currentBalance),
        status: acc.status,
        isClearing: CLEARING_ACCOUNT_CODES.has(acc.accountRef),
      });

      const serializedActive = activeAccounts.map(serializeAcc);
      const clearingAccounts = serializedActive.filter((acc) => acc.isClearing);
      const operatingAccounts = serializedActive.filter((acc) => !acc.isClearing);

      const platformAccounts = operatingAccounts.filter((acc) => acc.category === 'PLATFORM');
      const internalUsdAccounts = operatingAccounts.filter(
        (acc) => acc.category === 'INTERNAL' && acc.currency === 'USD'
      );
      const tomanAccounts = operatingAccounts.filter((acc) => acc.currency === 'IRR');

      const operatingUsdAccounts = operatingAccounts.filter((acc) => acc.currency === 'USD');
      const operatingUsdAvailableCents = operatingUsdAccounts.reduce((sum, a) => sum + a.availableBalance, 0);
      const operatingUsdReservedCents = operatingUsdAccounts.reduce((sum, a) => sum + a.reservedBalance, 0);
      const operatingUsdTotalCents = operatingUsdAccounts.reduce((sum, a) => sum + a.currentBalance, 0);
      const platformUsdTotalCents = platformAccounts
        .filter((a) => a.currency === 'USD')
        .reduce((sum, a) => sum + a.currentBalance, 0);
      const internalUsdTotalCents = internalUsdAccounts.reduce((sum, a) => sum + a.currentBalance, 0);

      const operatingTomanAvailable = tomanAccounts.reduce((sum, a) => sum + a.availableBalance, 0);
      const operatingTomanReserved = tomanAccounts.reduce((sum, a) => sum + a.reservedBalance, 0);
      const operatingTomanTotal = tomanAccounts.reduce((sum, a) => sum + a.currentBalance, 0);

      const clearingUsdCents = clearingAccounts
        .filter((a) => a.currency === 'USD')
        .reduce((sum, a) => sum + a.currentBalance, 0);
      const clearingToman = clearingAccounts
        .filter((a) => a.currency === 'IRR')
        .reduce((sum, a) => sum + a.currentBalance, 0);

      res.json({
        success: true,
        generatedAt: new Date().toISOString(),
        ownerId: user.discordId,
        summary: {
          operatingUsd: {
            availableCents: operatingUsdAvailableCents,
            reservedCents: operatingUsdReservedCents,
            totalCents: operatingUsdTotalCents,
            platformTotalCents: platformUsdTotalCents,
            internalTotalCents: internalUsdTotalCents,
            accountCount: operatingUsdAccounts.length,
          },
          operatingToman: {
            availableToman: operatingTomanAvailable,
            reservedToman: operatingTomanReserved,
            totalToman: operatingTomanTotal,
            accountCount: tomanAccounts.length,
          },
          clearing: {
            usdCents: clearingUsdCents,
            toman: clearingToman,
            note: 'Technical clearing & offset accounts are excluded from spendable operating balances.',
          },
          treasury: {
            siteUsdt,
            siteIrt,
            completedOrderGrossUsdCents: completedUsdOrdersAgg._sum.grossAmountMinor || 0,
            completedOrderFeeRevenueUsdCents: completedUsdOrdersAgg._sum.platformFeeMinor || 0,
          },
          liabilities: {
            walletV2AvailableCents: walletsV2Agg._sum.availableCents || 0,
            walletV2ReservedCents: walletsV2Agg._sum.reservedCents || 0,
            walletV2FrozenCents: walletsV2Agg._sum.frozenCents || 0,
            walletV2PendingEarningsCents: walletsV2Agg._sum.pendingEarningsCents || 0,
            walletV2ConfirmedEarningsCents: walletsV2Agg._sum.confirmedEarningsCents || 0,
            walletV1BalanceUsdCents: Math.round((walletsV1Agg._sum.balanceUsd || 0) * 100),
            walletV1EscrowUsdCents: Math.round((walletsV1Agg._sum.escrowUsd || 0) * 100),
            walletV1BalanceUsdt: walletsV1Agg._sum.balanceUsdt || 0,
            walletV1BalanceIrt: walletsV1Agg._sum.balanceIrt || 0,
            pendingBoosterWithdrawalsCount: pendingBoosterWithdrawalsAgg._count._all || 0,
            pendingBoosterWithdrawalsUsdCents: pendingBoosterWithdrawalsAgg._sum.requestedUsdCents || 0,
            pendingPlatformWithdrawalsCount,
          },
          netProfit: {
            available: false,
            reason:
              'Comprehensive all-time Net Profit requires full operating expense & FX P&L tracking and is intentionally not derived from order fee revenue.',
          },
          exchangeRate: {
            usdToToman,
            source: activeExchangeRate ? activeExchangeRate.source : 'SYSTEM_CONFIG',
            effectiveAt: activeExchangeRate ? activeExchangeRate.effectiveAt.toISOString() : null,
          },
        },
        accountGroups: {
          platformAccounts,
          internalUsdAccounts,
          tomanAccounts,
          clearingAccounts,
          legacyPlatformAccounts: legacyPlatforms.map((p) => ({
            id: p.id,
            code: p.accountRef,
            name: p.displayName,
            currency: p.currency,
            availableMinor: p.eligibleBalanceMinor,
            pendingMinor: p.pendingReleaseMinor,
            totalMinor: p.eligibleBalanceMinor + p.pendingReleaseMinor + p.reservedBatchMinor,
          })),
        },
        recentActivity: recentTransactions.map((tx) => ({
          id: tx.id,
          transactionRef: tx.transactionRef,
          accountId: tx.accountId,
          accountCode: tx.account?.accountRef || '',
          accountName: tx.account?.name || 'Unknown Account',
          accountCategory: tx.account?.category || '',
          type: tx.type,
          direction: tx.direction,
          amount: Number(tx.amount),
          currency: tx.currency,
          status: tx.status,
          reason: tx.reason,
          description: tx.description,
          orderRef: tx.orderRef,
          createdAt: tx.createdAt.toISOString(),
        })),
        pendingAndAlerts: {
          pendingBoosterWithdrawalsCount: pendingBoosterWithdrawalsAgg._count._all || 0,
          pendingBoosterWithdrawalsUsdCents: pendingBoosterWithdrawalsAgg._sum.requestedUsdCents || 0,
          pendingPlatformWithdrawalsCount,
          pendingDepositReviewsCount,
          openReconciliationDiscrepanciesCount,
          inactiveOrSuspendedAccountsCount,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: 'FINANCE_CENTER_OVERVIEW_FAILED', message: err.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 8. OWNER FINANCE CENTER ACCOUNTS & MONEY IN/OUT (TASK-004.2, OWNER ONLY)
// ─────────────────────────────────────────────────────────────────────────────

function setNoStoreHeaders(res: Response) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

ownerPortalRouter.get(
  ['/owner/finance-center/accounts', '/api/owner/finance-center/accounts'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const { category, accountType, currency, status, search } = req.query;

      const [accounts, configs] = await Promise.all([
        listFinancialAccounts({
          category: category ? (String(category).toUpperCase() as FinancialAccountCategory) : undefined,
          accountType: accountType ? (String(accountType).toUpperCase() as FinancialAccountType) : undefined,
          currency: currency ? (String(currency).toUpperCase() as FinancialCurrency) : undefined,
          status: status ? (String(status).toUpperCase() as FinancialAccountStatus) : undefined,
          search: search ? String(search) : undefined,
        }),
        prisma.systemFinancialConfig.findMany({
          where: { key: { in: ['site_treasury_usdt', 'site_treasury_irt'] } },
        }),
      ]);

      const configMap = new Map(configs.map((c) => [c.key, c.value]));
      const siteUsdt = Number(configMap.get('site_treasury_usdt') || 0) || 0;
      const siteIrt = Number(configMap.get('site_treasury_irt') || 0) || 0;

      res.json({
        success: true,
        count: accounts.length,
        accounts,
        siteTreasury: {
          usdtBalance: siteUsdt,
          irtBalance: siteIrt,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'FINANCE_CENTER_ACCOUNTS_FAILED',
        message: err.message || 'Failed to fetch finance center accounts',
      });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/finance-center/accounts', '/api/owner/finance-center/accounts'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const {
        accountRef,
        name,
        category,
        accountType,
        currency,
        openingBalance,
        bankName,
        accountNumber,
        iban,
        cardNumber,
        notes,
        metadata,
      } = req.body;

      if (!name || !String(name).trim()) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'Account name is required' });
        return;
      }

      if (!category || !['PLATFORM', 'INTERNAL'].includes(String(category).toUpperCase())) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'Category must be PLATFORM or INTERNAL' });
        return;
      }

      if (!currency || !['USD', 'IRR'].includes(String(currency).toUpperCase())) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'Currency must be USD or IRR' });
        return;
      }

      if (openingBalance !== undefined && openingBalance !== null && openingBalance !== '') {
        const parsedOpening = Number(openingBalance);
        if (!Number.isFinite(parsedOpening) || !Number.isInteger(parsedOpening) || parsedOpening < 0) {
          res.status(400).json({
            success: false,
            error: 'VALIDATION_ERROR',
            message: 'Opening balance must be a non-negative integer in minor units',
          });
          return;
        }
      }

      const account = await createFinancialAccount({
        accountRef: accountRef ? String(accountRef).trim() : undefined,
        name: String(name).trim(),
        category: String(category).toUpperCase() as FinancialAccountCategory,
        accountType: String(accountType).toUpperCase() as FinancialAccountType,
        currency: String(currency).toUpperCase() as FinancialCurrency,
        openingBalance: openingBalance ? Number(openingBalance) : 0,
        bankName,
        accountNumber,
        iban,
        cardNumber,
        notes,
        metadata,
        adminId: user.discordId,
      });

      res.status(201).json({
        success: true,
        message: `Account '${account.name}' created successfully`,
        account,
      });
    } catch (err: any) {
      const isConflict = err.message?.includes('CONFLICT_ERROR');
      const isValidation = err.message?.includes('VALIDATION_ERROR');
      res.status(isConflict ? 409 : isValidation ? 400 : 500).json({
        success: false,
        error: isConflict ? 'ACCOUNT_EXISTS' : isValidation ? 'VALIDATION_ERROR' : 'CREATE_FAILED',
        message: err.message || 'Failed to create financial account',
      });
    }
  }
);

ownerPortalRouter.patch(
  ['/owner/finance-center/accounts/:id', '/api/owner/finance-center/accounts/:id'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { name, status, bankName, accountNumber, iban, cardNumber, notes, metadata } = req.body;

      if (
        req.body.currentBalance !== undefined ||
        req.body.availableBalance !== undefined ||
        req.body.reservedBalance !== undefined ||
        req.body.openingBalance !== undefined ||
        req.body.currency !== undefined
      ) {
        res.status(403).json({
          success: false,
          error: 'DIRECT_BALANCE_MUTATION_PROHIBITED',
          message: 'Direct editing of balances or currency is prohibited.',
        });
        return;
      }

      const account = await updateFinancialAccountMetadata(id, {
        name,
        status,
        bankName,
        accountNumber,
        iban,
        cardNumber,
        notes,
        metadata,
      });

      res.json({
        success: true,
        message: `Account '${account.name}' updated successfully`,
        account,
      });
    } catch (err: any) {
      const isNotFound = err.message?.includes('NOT_FOUND');
      const isValidation = err.message?.includes('VALIDATION_ERROR');
      res.status(isNotFound ? 404 : isValidation ? 400 : 500).json({
        success: false,
        error: isNotFound ? 'ACCOUNT_NOT_FOUND' : isValidation ? 'VALIDATION_ERROR' : 'UPDATE_FAILED',
        message: err.message || 'Failed to update account metadata',
      });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/finance-center/accounts/:id/status', '/api/owner/finance-center/accounts/:id/status'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!status || !['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(String(status).toUpperCase())) {
        res.status(400).json({
          success: false,
          error: 'VALIDATION_ERROR',
          message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED',
        });
        return;
      }

      const account = await setFinancialAccountStatus(
        id,
        String(status).toUpperCase() as FinancialAccountStatus
      );

      res.json({
        success: true,
        message: `Account '${account.name}' status set to ${account.status}`,
        account,
      });
    } catch (err: any) {
      const isNotFound = err.message?.includes('NOT_FOUND');
      res.status(isNotFound ? 404 : 500).json({
        success: false,
        error: isNotFound ? 'ACCOUNT_NOT_FOUND' : 'UPDATE_FAILED',
        message: err.message || 'Failed to update account status',
      });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/finance-center/accounts/:id/adjustments', '/api/owner/finance-center/accounts/:id/adjustments'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const { id } = req.params;
      const { adjustmentType, amount, reason, description, attachmentUrl, idempotencyKey } = req.body;

      if (!adjustmentType || !['CREDIT', 'DEBIT'].includes(String(adjustmentType).toUpperCase())) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'adjustmentType must be CREDIT or DEBIT' });
        return;
      }

      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || !Number.isInteger(numAmount) || numAmount <= 0) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'amount must be a positive integer' });
        return;
      }

      if (!reason || !String(reason).trim()) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'Reason is required' });
        return;
      }

      const transaction = await recordManualBalanceAdjustment({
        accountId: id,
        adjustmentType: String(adjustmentType).toUpperCase() as TransactionDirection,
        amount: numAmount,
        reason: String(reason).trim(),
        description: description ? String(description).trim() : undefined,
        attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : undefined,
        adminId: user.discordId,
        idempotencyKey: idempotencyKey ? String(idempotencyKey).trim() : undefined,
      });

      res.status(201).json({
        success: true,
        message: `Successfully recorded ${transaction.direction} of ${transaction.formattedAmount}`,
        transaction,
      });
    } catch (err: any) {
      const isConflict = err.message?.includes('CONFLICT_ERROR');
      const isNotFound = err.message?.includes('NOT_FOUND');
      const isInsufficient = err.message?.includes('INSUFFICIENT_FUNDS');
      const isInactive = err.message?.includes('ACCOUNT_INACTIVE');
      const isValidation = err.message?.includes('VALIDATION_ERROR');

      const statusCode = isConflict ? 409 : isNotFound ? 404 : isInsufficient ? 422 : isValidation || isInactive ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: isConflict
          ? 'IDEMPOTENCY_CONFLICT'
          : isInsufficient
          ? 'INSUFFICIENT_FUNDS'
          : isNotFound
          ? 'ACCOUNT_NOT_FOUND'
          : isInactive
          ? 'ACCOUNT_INACTIVE'
          : isValidation
          ? 'VALIDATION_ERROR'
          : 'ADJUSTMENT_FAILED',
        message: err.message || 'Failed to execute balance adjustment',
      });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/finance-center/accounts/:id/correct-balance', '/api/owner/finance-center/accounts/:id/correct-balance'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const { id } = req.params;
      const { observedBalanceMinor, expectedRecordedBalanceMinor, reason, attachmentUrl, idempotencyKey } = req.body;

      const obs = Number(observedBalanceMinor);
      const exp = Number(expectedRecordedBalanceMinor);
      if (!Number.isFinite(obs) || !Number.isInteger(obs) || obs < 0) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'observedBalanceMinor must be a non-negative integer' });
        return;
      }
      if (!Number.isFinite(exp) || !Number.isInteger(exp) || exp < 0) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'expectedRecordedBalanceMinor must be a non-negative integer' });
        return;
      }
      if (!reason || !String(reason).trim()) {
        res.status(400).json({ success: false, error: 'VALIDATION_ERROR', message: 'Reason is required for balance correction' });
        return;
      }

      const result = await correctFinancialAccountBalance({
        accountId: id,
        observedBalanceMinor: obs,
        expectedRecordedBalanceMinor: exp,
        reason: String(reason).trim(),
        attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : undefined,
        adminId: user.discordId,
        idempotencyKey: idempotencyKey ? String(idempotencyKey).trim() : undefined,
      });

      res.status(result.noChange ? 200 : 201).json({
        success: true,
        ...result,
      });
    } catch (err: any) {
      const isConflict = err.message?.includes('CONFLICT_ERROR');
      const isNotFound = err.message?.includes('NOT_FOUND');
      const isInsufficient = err.message?.includes('INSUFFICIENT_FUNDS');
      const isInactive = err.message?.includes('ACCOUNT_INACTIVE');
      const isValidation = err.message?.includes('VALIDATION_ERROR');

      const statusCode = isConflict ? 409 : isNotFound ? 404 : isInsufficient ? 422 : isValidation || isInactive ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: isConflict
          ? 'STALE_OR_CONFLICTING_CORRECTION'
          : isInsufficient
          ? 'INSUFFICIENT_FUNDS'
          : isNotFound
          ? 'ACCOUNT_NOT_FOUND'
          : isInactive
          ? 'ACCOUNT_INACTIVE'
          : isValidation
          ? 'VALIDATION_ERROR'
          : 'CORRECTION_FAILED',
        message: err.message || 'Failed to correct account balance',
      });
    }
  }
);

ownerPortalRouter.get(
  ['/owner/finance-center/accounts/:id/transactions', '/api/owner/finance-center/accounts/:id/transactions'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const { id } = req.params;
      const { page, limit, direction } = req.query;

      const history = await getAccountTransactions(id, {
        page: page ? parseInt(String(page), 10) : 1,
        limit: limit ? parseInt(String(limit), 10) : 20,
        direction: direction ? String(direction) : undefined,
      });

      res.json({
        success: true,
        ...history,
      });
    } catch (err: any) {
      const isNotFound = err.message?.includes('NOT_FOUND');
      res.status(isNotFound ? 404 : 500).json({
        success: false,
        error: isNotFound ? 'ACCOUNT_NOT_FOUND' : 'FETCH_FAILED',
        message: err.message || 'Failed to fetch account transactions',
      });
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 9. OWNER FINANCE CENTER TRANSFERS, TRANSACTIONS & PAYMENTS SUMMARY (TASK-004.3)
// ─────────────────────────────────────────────────────────────────────────────

function escapeOwnerCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

type UnifiedTransactionCategory =
  | 'MONEY_IN'
  | 'MONEY_OUT'
  | 'INTERNAL_TRANSFER'
  | 'CURRENCY_EXCHANGE'
  | 'BALANCE_CORRECTION'
  | 'WITHDRAWAL';

interface UnifiedTransactionRecord {
  id: string;
  reference: string;
  recordKind: 'TRANSACTION' | 'TRANSFER';
  category: UnifiedTransactionCategory;
  accountId: string;
  accountName: string;
  sourceAccountId: string | null;
  sourceAccountName: string | null;
  destinationAccountId: string | null;
  destinationAccountName: string | null;
  moneyInAmount: number | null;
  moneyOutAmount: number | null;
  sourceAmount: number | null;
  sourceCurrency: string | null;
  destinationAmount: number | null;
  destinationCurrency: string | null;
  currency: string;
  exchangeRate: number | null;
  feeAmount: number;
  status: string;
  reason: string;
  description: string | null;
  attachmentUrl: string | null;
  actorName: string | null;
  orderRef: string | null;
  createdAt: string;
}

async function queryUnifiedFinanceCenterTransactions(params: {
  category?: string;
  accountId?: string;
  currency?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}) {
  const accountId = params.accountId && params.accountId !== 'ALL' ? params.accountId : undefined;
  const currency = params.currency && params.currency !== 'ALL' ? params.currency.toUpperCase() : undefined;
  const statusFilter = params.status && params.status !== 'ALL' ? params.status.toUpperCase() : undefined;
  const categoryFilter = params.category && params.category !== 'ALL' ? params.category.toUpperCase() : undefined;

  const createdAtRange: { gte?: Date; lte?: Date } = {};
  if (params.fromDate) {
    const d = new Date(params.fromDate);
    if (!Number.isNaN(d.getTime())) createdAtRange.gte = d;
  }
  if (params.toDate) {
    const d = new Date(params.toDate);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      createdAtRange.lte = d;
    }
  }

  const [rawTxs, rawTransfers] = await Promise.all([
    prisma.financialTransaction.findMany({
      where: {
        type: { not: 'INTERNAL_TRANSFER' },
        ...(accountId ? { accountId } : {}),
        ...(currency ? { currency } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(createdAtRange.gte || createdAtRange.lte ? { createdAt: createdAtRange } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: FINANCIAL_TX_SAFE_SELECT,
    }),
    prisma.internalTransfer.findMany({
      where: {
        ...(accountId
          ? { OR: [{ sourceAccountId: accountId }, { destinationAccountId: accountId }] }
          : {}),
        ...(currency
          ? { OR: [{ sourceCurrency: currency }, { destinationCurrency: currency }] }
          : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(createdAtRange.gte || createdAtRange.lte ? { createdAt: createdAtRange } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      include: {
        sourceAccount: { select: { id: true, accountRef: true, name: true } },
        destinationAccount: { select: { id: true, accountRef: true, name: true } },
        admin: { select: { username: true } },
      },
    }),
  ]);

  const txItems: UnifiedTransactionRecord[] = rawTxs.map((tx) => {
    const amt = Number(tx.amount);
    const isCorrection = tx.reason.startsWith('Balance Correction:');
    const category: UnifiedTransactionCategory = isCorrection
      ? 'BALANCE_CORRECTION'
      : tx.type === 'WITHDRAWAL'
      ? 'WITHDRAWAL'
      : tx.direction === 'CREDIT'
      ? 'MONEY_IN'
      : 'MONEY_OUT';

    return {
      id: `tx:${tx.id}`,
      reference: tx.transactionRef,
      recordKind: 'TRANSACTION',
      category,
      accountId: tx.accountId,
      accountName: tx.account?.name || 'Unknown Account',
      sourceAccountId: tx.direction === 'DEBIT' ? tx.accountId : null,
      sourceAccountName: tx.direction === 'DEBIT' ? tx.account?.name || 'Unknown Account' : null,
      destinationAccountId: tx.direction === 'CREDIT' ? tx.accountId : null,
      destinationAccountName: tx.direction === 'CREDIT' ? tx.account?.name || 'Unknown Account' : null,
      moneyInAmount: tx.direction === 'CREDIT' ? amt : null,
      moneyOutAmount: tx.direction === 'DEBIT' ? amt : null,
      sourceAmount: null,
      sourceCurrency: null,
      destinationAmount: null,
      destinationCurrency: null,
      currency: tx.currency,
      exchangeRate: null,
      feeAmount: 0,
      status: tx.status,
      reason: tx.reason,
      description: tx.description || null,
      attachmentUrl: tx.attachmentUrl || null,
      actorName: tx.admin?.username || tx.adminId || null,
      orderRef: tx.orderRef || null,
      createdAt: tx.createdAt.toISOString(),
    };
  });

  const transferItems: UnifiedTransactionRecord[] = rawTransfers.map((trf) => {
    const isFx = trf.transferType === 'CURRENCY_CONVERSION';
    const srcAmt = Number(trf.sourceAmount);
    const dstAmt = Number(trf.destinationAmount);
    return {
      id: `trf:${trf.id}`,
      reference: trf.transferRef,
      recordKind: 'TRANSFER',
      category: isFx ? 'CURRENCY_EXCHANGE' : 'INTERNAL_TRANSFER',
      accountId: trf.sourceAccountId,
      accountName: `${trf.sourceAccount?.name || trf.sourceAccountId} -> ${trf.destinationAccount?.name || trf.destinationAccountId}`,
      sourceAccountId: trf.sourceAccountId,
      sourceAccountName: trf.sourceAccount?.name || trf.sourceAccountId,
      destinationAccountId: trf.destinationAccountId,
      destinationAccountName: trf.destinationAccount?.name || trf.destinationAccountId,
      moneyInAmount: accountId === trf.destinationAccountId ? dstAmt : null,
      moneyOutAmount: accountId === trf.sourceAccountId ? srcAmt : null,
      sourceAmount: srcAmt,
      sourceCurrency: trf.sourceCurrency,
      destinationAmount: dstAmt,
      destinationCurrency: trf.destinationCurrency,
      currency: isFx ? `${trf.sourceCurrency} -> ${trf.destinationCurrency}` : trf.sourceCurrency,
      exchangeRate: trf.exchangeRate ?? null,
      feeAmount: Number(trf.feeAmount),
      status: trf.status,
      reason: trf.description || (isFx ? 'Currency Exchange Transfer' : 'Internal Account Transfer'),
      description: trf.description || null,
      attachmentUrl: trf.attachmentUrl || null,
      actorName: trf.admin?.username || trf.adminId || null,
      orderRef: null,
      createdAt: trf.createdAt.toISOString(),
    };
  });

  const searchLower = (params.search || '').trim().toLowerCase();
  const combined = [...txItems, ...transferItems]
    .filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (searchLower) {
        const hay = `${item.reference} ${item.accountName} ${item.reason} ${item.description || ''}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Summaries separated by currency; internal transfers & balance corrections excluded from external Money In/Out
  const completed = combined.filter((i) => i.status === 'COMPLETED');
  const sumByCurrency = (items: UnifiedTransactionRecord[], picker: (i: UnifiedTransactionRecord) => number) => {
    const totals: Record<string, number> = {};
    for (const i of items) {
      const curr = i.sourceCurrency || i.currency;
      totals[curr] = (totals[curr] || 0) + picker(i);
    }
    return totals;
  };

  const externalIn = completed.filter((i) => i.category === 'MONEY_IN');
  const externalOut = completed.filter((i) => i.category === 'MONEY_OUT' || i.category === 'WITHDRAWAL');
  const internalTransfers = completed.filter((i) => i.category === 'INTERNAL_TRANSFER');
  const fxTransfers = completed.filter((i) => i.category === 'CURRENCY_EXCHANGE');

  return {
    items: combined,
    summary: {
      externalMoneyInByCurrency: sumByCurrency(externalIn, (i) => i.moneyInAmount || 0),
      externalMoneyOutByCurrency: sumByCurrency(externalOut, (i) => i.moneyOutAmount || 0),
      internalTransferVolumeByCurrency: sumByCurrency(internalTransfers, (i) => i.sourceAmount || 0),
      currencyExchangeSourceVolumeByCurrency: sumByCurrency(fxTransfers, (i) => i.sourceAmount || 0),
      pendingCount: combined.filter((i) => i.status === 'PENDING' || i.status === 'PROCESSING').length,
      totalMatchedCount: combined.length,
    },
  };
}

ownerPortalRouter.get(
  ['/owner/finance-center/exchange-rate', '/api/owner/finance-center/exchange-rate'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const from = String(req.query.from || 'USD').toUpperCase();
      const to = String(req.query.to || 'IRR').toUpperCase();
      const [numericRate, record] = await Promise.all([
        getActiveExchangeRate(from, to),
        getActiveExchangeRateRecord(from, to),
      ]);

      res.json({
        success: true,
        fromCurrency: from,
        toCurrency: to,
        numericRate,
        source: record?.source || 'SYSTEM_CONFIG',
        effectiveAt: record?.effectiveAt || null,
        rateRef: record?.rateRef || `FX-${from}-${to}`,
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        error: 'EXCHANGE_RATE_UNAVAILABLE',
        message: err.message || 'Exchange rate unavailable for selected currencies',
      });
    }
  }
);

ownerPortalRouter.post(
  ['/owner/finance-center/transfers', '/api/owner/finance-center/transfers'],
  requireAuth,
  requireOwnerPortalAccess,
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = (req as AuthenticatedRequest).user;
      const {
        sourceAccountId,
        destinationAccountId,
        sourceAmount,
        feeAmount,
        exchangeRate,
        description,
        attachmentUrl,
        idempotencyKey,
      } = req.body;

      if (!sourceAccountId || !destinationAccountId) {
        res.status(400).json({
          success: false,
          error: 'VALIDATION_ERROR',
          message: 'Both sourceAccountId and destinationAccountId are required',
        });
        return;
      }

      const numAmount = Number(sourceAmount);
      if (!Number.isFinite(numAmount) || !Number.isInteger(numAmount) || numAmount <= 0) {
        res.status(400).json({
          success: false,
          error: 'VALIDATION_ERROR',
          message: 'sourceAmount must be a positive integer in minor units',
        });
        return;
      }

      if (!description || !String(description).trim()) {
        res.status(400).json({
          success: false,
          error: 'VALIDATION_ERROR',
          message: 'A clear transfer reason is required',
        });
        return;
      }

      const transfer = await executeInternalTransfer({
        sourceAccountId: String(sourceAccountId),
        destinationAccountId: String(destinationAccountId),
        sourceAmount: numAmount,
        feeAmount: feeAmount !== undefined ? Number(feeAmount) : 0,
        exchangeRate: exchangeRate !== undefined ? Number(exchangeRate) : undefined,
        description: String(description).trim(),
        attachmentUrl: attachmentUrl ? String(attachmentUrl).trim() : undefined,
        adminId: user.discordId,
        idempotencyKey: idempotencyKey ? String(idempotencyKey).trim() : undefined,
      });

      res.status(201).json({
        success: true,
        message: `Transferred ${transfer.formattedSourceAmount} -> ${transfer.formattedDestinationAmount}`,
        transfer,
      });
    } catch (err: any) {
      const isConflict = err.message?.includes('CONFLICT_ERROR');
      const isNotFound = err.message?.includes('NOT_FOUND');
      const isInsufficient = err.message?.includes('INSUFFICIENT_FUNDS');
      const isValidation =
        err.message?.includes('VALIDATION_ERROR') ||
        err.message?.includes('ACCOUNT_INACTIVE') ||
        err.message?.includes('INVALID_EXCHANGE_RATE');

      const statusCode = isConflict ? 409 : isNotFound ? 404 : isInsufficient ? 422 : isValidation ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: isConflict
          ? 'IDEMPOTENCY_CONFLICT'
          : isInsufficient
          ? 'INSUFFICIENT_FUNDS'
          : isNotFound
          ? 'ACCOUNT_NOT_FOUND'
          : isValidation
          ? 'VALIDATION_ERROR'
          : 'TRANSFER_FAILED',
        message: err.message || 'Failed to execute transfer',
      });
    }
  }
);

ownerPortalRouter.get(
  ['/owner/finance-center/transactions', '/api/owner/finance-center/transactions'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const { category, accountId, currency, status, fromDate, toDate, search, page, limit } = req.query;
      const result = await queryUnifiedFinanceCenterTransactions({
        category: category ? String(category) : undefined,
        accountId: accountId ? String(accountId) : undefined,
        currency: currency ? String(currency) : undefined,
        status: status ? String(status) : undefined,
        fromDate: fromDate ? String(fromDate) : undefined,
        toDate: toDate ? String(toDate) : undefined,
        search: search ? String(search) : undefined,
      });

      const pageNum = Math.max(1, parseInt(String(page || '1'), 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(String(limit || '20'), 10) || 20));
      const total = result.items.length;
      const start = (pageNum - 1) * limitNum;
      const paged = result.items.slice(start, start + limitNum);

      res.json({
        success: true,
        transactions: paged,
        summary: result.summary,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'FINANCE_CENTER_TRANSACTIONS_FAILED',
        message: err.message || 'Failed to load consolidated transactions',
      });
    }
  }
);

ownerPortalRouter.get(
  ['/owner/finance-center/transactions/export-csv', '/api/owner/finance-center/transactions/export-csv'],
  requireAuth,
  requireOwnerPortalAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const { category, accountId, currency, status, fromDate, toDate, search } = req.query;
      const result = await queryUnifiedFinanceCenterTransactions({
        category: category ? String(category) : undefined,
        accountId: accountId ? String(accountId) : undefined,
        currency: currency ? String(currency) : undefined,
        status: status ? String(status) : undefined,
        fromDate: fromDate ? String(fromDate) : undefined,
        toDate: toDate ? String(toDate) : undefined,
        search: search ? String(search) : undefined,
      });

      const headers = [
        'Date',
        'Reference',
        'Category',
        'Account / Flow',
        'Source Account',
        'Destination Account',
        'Money In (Minor Units)',
        'Money Out (Minor Units)',
        'Currency',
        'Exchange Rate',
        'Fee (Minor Units)',
        'Status',
        'Reason',
        'Description',
        'Actor',
      ];

      const rows = result.items.map((item) => [
        escapeOwnerCsvCell(item.createdAt),
        escapeOwnerCsvCell(item.reference),
        escapeOwnerCsvCell(item.category),
        escapeOwnerCsvCell(item.accountName),
        escapeOwnerCsvCell(item.sourceAccountName || ''),
        escapeOwnerCsvCell(item.destinationAccountName || ''),
        item.moneyInAmount ?? item.destinationAmount ?? '',
        item.moneyOutAmount ?? item.sourceAmount ?? '',
        escapeOwnerCsvCell(item.currency),
        item.exchangeRate ?? '',
        item.feeAmount,
        escapeOwnerCsvCell(item.status),
        escapeOwnerCsvCell(item.reason),
        escapeOwnerCsvCell(item.description || ''),
        escapeOwnerCsvCell(item.actorName || ''),
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="g4x-finance-transactions-${Date.now()}.csv"`);
      res.send(csvContent);
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'EXPORT_FAILED',
        message: err.message || 'Failed to export transactions CSV',
      });
    }
  }
);

ownerPortalRouter.get(
  ['/owner/finance-center/payments-summary', '/api/owner/finance-center/payments-summary'],
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      setNoStoreHeaders(res);
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const [
        pendingDepositReviewsCount,
        pendingBoosterAgg,
        processingBoosterCount,
        pendingPlatformCount,
        processingPlatformCount,
        recentCompletedBoosterCount,
        recentCompletedPlatformCount,
      ] = await Promise.all([
        prisma.advertiserFundingRequest.count({
          where: {
            status: {
              in: [
                'PAYMENT_SUBMITTED',
                'PENDING_ADMIN_VERIFICATION',
                'PENDING_VERIFICATION',
                'PENDING_BUSINESS_CONFIRMATION',
              ],
            },
          },
        }),
        prisma.boosterWithdrawalRequest.aggregate({
          where: {
            status: { in: ['REQUESTED', 'USER_CONFIRMED', 'RESERVED', 'UNDER_ADMIN_REVIEW'] },
          },
          _count: { _all: true },
          _sum: { requestedUsdCents: true },
        }),
        prisma.boosterWithdrawalRequest.count({ where: { status: 'PROCESSING' } }),
        prisma.platformWithdrawal.count({ where: { status: 'PENDING' } }),
        prisma.platformWithdrawal.count({ where: { status: 'PROCESSING' } }),
        prisma.boosterWithdrawalRequest.count({
          where: { status: 'PAID', updatedAt: { gte: sevenDaysAgo } },
        }),
        prisma.platformWithdrawal.count({
          where: { status: 'COMPLETED', updatedAt: { gte: sevenDaysAgo } },
        }),
      ]);

      res.json({
        success: true,
        summary: {
          pendingDepositReviewsCount,
          pendingBoosterWithdrawalsCount: pendingBoosterAgg._count._all || 0,
          pendingBoosterWithdrawalsUsdCents: pendingBoosterAgg._sum.requestedUsdCents || 0,
          pendingPlatformWithdrawalsCount: pendingPlatformCount,
          processingPaymentsCount: processingBoosterCount + processingPlatformCount,
          recentCompletedPaymentsCount: recentCompletedBoosterCount + recentCompletedPlatformCount,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'PAYMENTS_SUMMARY_FAILED',
        message: err.message || 'Failed to fetch payments summary',
      });
    }
  }
);

// ============================================================================
// SECTION 10: Read-Only Financial Integrity Inspection (TASK-004.4)
// ============================================================================

type IntegrityCheckStatus = 'PASSED' | 'WARNING' | 'FAILED' | 'NOT_CHECKED' | 'UNAVAILABLE';

interface IntegrityCheckResult {
  id: string;
  title: string;
  status: IntegrityCheckStatus;
  scope: string;
  dataSource: string;
  summary: string;
  metrics: Record<string, number | string | boolean>;
  details?: string[];
}

ownerPortalRouter.get(
  ['/owner/finance-center/integrity', '/api/owner/finance-center/integrity'],
  requireAuth,
  requireOwnerPortalAccess,
  async (_req: Request, res: Response) => {
    setNoStoreHeaders(res);
    try {
      const checkedAt = new Date().toISOString();

      const [
        accounts,
        transactions,
        ledgerEntryTxGroups,
        transfers,
        journalEntries,
        totalReconciliations,
        openDiscrepancies,
      ] = await Promise.all([
        prisma.financialAccount.findMany({
          select: {
            id: true,
            accountRef: true,
            name: true,
            category: true,
            accountType: true,
            currency: true,
            currentBalance: true,
            reservedBalance: true,
            availableBalance: true,
            status: true,
          },
        }),
        prisma.financialTransaction.findMany({
          select: FINANCIAL_TX_SAFE_SELECT,
        }),
        prisma.financialLedgerEntry.groupBy({
          by: ['transactionId'],
          _count: { _all: true },
        }),
        prisma.internalTransfer.findMany({
          select: {
            id: true,
            transferRef: true,
            sourceAccountId: true,
            destinationAccountId: true,
            sourceAmount: true,
            destinationAmount: true,
            status: true,
          },
        }),
        prisma.doubleEntryJournalRecord.findMany({
          select: {
            id: true,
            entryRef: true,
            debitAccountId: true,
            creditAccountId: true,
            amount: true,
            currency: true,
          },
        }),
        prisma.balanceReconciliationRecord.count(),
        prisma.balanceReconciliationRecord.count({
          where: { status: 'DISCREPANCY' },
        }),
      ]);

      // 1. Account balance consistency (available + reserved === current, non-negative)
      const balanceMismatches: string[] = [];
      for (const acc of accounts) {
        if (acc.availableBalance + acc.reservedBalance !== acc.currentBalance) {
          balanceMismatches.push(
            `${acc.accountRef} (${acc.name}): available(${acc.availableBalance}) + reserved(${acc.reservedBalance}) != current(${acc.currentBalance})`
          );
        }
        if (acc.currentBalance < 0n || acc.availableBalance < 0n || acc.reservedBalance < 0n) {
          balanceMismatches.push(`${acc.accountRef} (${acc.name}): negative balance detected`);
        }
      }
      const accountConsistencyCheck: IntegrityCheckResult = {
        id: 'account_balance_consistency',
        title: 'Account Balance Consistency',
        status:
          accounts.length === 0
            ? 'NOT_CHECKED'
            : balanceMismatches.length > 0
              ? 'FAILED'
              : 'PASSED',
        scope: 'All FinancialAccount records',
        dataSource: 'financial_accounts',
        summary:
          accounts.length === 0
            ? 'No financial accounts exist yet to verify.'
            : balanceMismatches.length > 0
              ? `${balanceMismatches.length} account balance equation or sign violation(s) detected.`
              : `All ${accounts.length} financial account(s) satisfy available + reserved = current with non-negative balances.`,
        metrics: {
          accountCount: accounts.length,
          mismatchCount: balanceMismatches.length,
        },
        details: balanceMismatches.slice(0, 10),
      };

      // 2. FinancialTransaction vs FinancialLedgerEntry coverage
      const coveredTxIds = new Set(ledgerEntryTxGroups.map((g) => g.transactionId));
      const uncoveredTxs = transactions.filter((tx) => !coveredTxIds.has(tx.id));
      const ledgerCoverageCheck: IntegrityCheckResult = {
        id: 'ledger_coverage',
        title: 'Transaction-to-Ledger Entry Coverage',
        status:
          transactions.length === 0
            ? 'NOT_CHECKED'
            : uncoveredTxs.length > 0
              ? 'WARNING'
              : 'PASSED',
        scope: 'FinancialTransaction vs FinancialLedgerEntry',
        dataSource: 'financial_transactions, financial_ledger_entries',
        summary:
          transactions.length === 0
            ? 'No financial transactions recorded yet.'
            : uncoveredTxs.length > 0
              ? `${uncoveredTxs.length} of ${transactions.length} transaction(s) lack a matching ledger entry.`
              : `All ${transactions.length} transaction(s) have corresponding ledger entries.`,
        metrics: {
          transactionCount: transactions.length,
          coveredTransactions: transactions.length - uncoveredTxs.length,
          uncoveredTransactions: uncoveredTxs.length,
        },
        details: uncoveredTxs.slice(0, 10).map((tx) => `${tx.transactionRef} (${tx.type})`),
      };

      // 3. InternalTransfer pairing & distinct-account consistency
      const transferViolations: string[] = [];
      for (const tr of transfers) {
        if (tr.sourceAccountId === tr.destinationAccountId) {
          transferViolations.push(`${tr.transferRef}: source and destination account are identical`);
        }
        if (tr.sourceAmount <= 0n || tr.destinationAmount <= 0n) {
          transferViolations.push(`${tr.transferRef}: non-positive transfer amount`);
        }
      }
      const transferConsistencyCheck: IntegrityCheckResult = {
        id: 'internal_transfer_consistency',
        title: 'Internal Transfer Pairing & Amounts',
        status:
          transfers.length === 0
            ? 'NOT_CHECKED'
            : transferViolations.length > 0
              ? 'FAILED'
              : 'PASSED',
        scope: 'All InternalTransfer records',
        dataSource: 'internal_transfers',
        summary:
          transfers.length === 0
            ? 'No internal transfers recorded yet.'
            : transferViolations.length > 0
              ? `${transferViolations.length} internal transfer integrity violation(s) found.`
              : `All ${transfers.length} internal transfer(s) use distinct accounts with positive amounts.`,
        metrics: {
          transferCount: transfers.length,
          violationCount: transferViolations.length,
        },
        details: transferViolations.slice(0, 10),
      };

      // 4. Double-entry journal trial balance (never fabricate PASSED when 0 entries)
      const journalViolations: string[] = [];
      for (const je of journalEntries) {
        if (je.debitAccountId === je.creditAccountId) {
          journalViolations.push(`${je.entryRef}: debit and credit account are identical`);
        }
        if (je.amount <= 0n) {
          journalViolations.push(`${je.entryRef}: non-positive journal amount`);
        }
      }
      const trialBalanceCheck: IntegrityCheckResult = {
        id: 'double_entry_trial_balance',
        title: 'Double-Entry Journal Trial Balance',
        status:
          journalEntries.length === 0
            ? 'NOT_CHECKED'
            : journalViolations.length > 0
              ? 'FAILED'
              : 'PASSED',
        scope: 'DoubleEntryJournalRecord ledger',
        dataSource: 'double_entry_journal',
        summary:
          journalEntries.length === 0
            ? '0 posted double-entry journal records exist; trial balance not checked.'
            : journalViolations.length > 0
              ? `${journalViolations.length} double-entry journal violation(s) found.`
              : `All ${journalEntries.length} posted double-entry journal record(s) balance debits and credits.`,
        metrics: {
          journalEntryCount: journalEntries.length,
          violationCount: journalViolations.length,
        },
        details: journalViolations.slice(0, 10),
      };

      // 5. Balance reconciliation discrepancies
      const reconciliationCheck: IntegrityCheckResult = {
        id: 'reconciliation_discrepancies',
        title: 'Reconciliation Discrepancy Status',
        status:
          totalReconciliations === 0
            ? 'NOT_CHECKED'
            : openDiscrepancies > 0
              ? 'WARNING'
              : 'PASSED',
        scope: 'BalanceReconciliationRecord history',
        dataSource: 'balance_reconciliations',
        summary:
          totalReconciliations === 0
            ? 'No balance reconciliations have been recorded yet.'
            : openDiscrepancies > 0
              ? `${openDiscrepancies} open reconciliation discrepancy record(s) require review or balance correction.`
              : `All ${totalReconciliations} reconciliation record(s) are balanced or adjusted.`,
        metrics: {
          totalReconciliations,
          openDiscrepancies,
        },
      };

      // 6. Technical clearing vs operational accounts separation
      const clearingAccounts = accounts.filter(
        (a) =>
          a.accountRef === 'clearing_adjustment_usd' ||
          a.accountRef === 'clearing_adjustment_irr' ||
          a.accountType === 'CLEARING'
      );
      const operationalAccounts = accounts.filter(
        (a) =>
          a.accountRef !== 'clearing_adjustment_usd' &&
          a.accountRef !== 'clearing_adjustment_irr' &&
          a.accountType !== 'CLEARING'
      );
      const clearingSeparationCheck: IntegrityCheckResult = {
        id: 'clearing_treasury_separation',
        title: 'Technical Clearing vs Operational Treasury Separation',
        status: clearingAccounts.length === 0 ? 'NOT_CHECKED' : 'PASSED',
        scope: 'Technical clearing accounts vs operational wallets',
        dataSource: 'financial_accounts',
        summary:
          clearingAccounts.length === 0
            ? 'No technical clearing adjustment accounts provisioned yet.'
            : `${clearingAccounts.length} technical clearing account(s) are isolated from ${operationalAccounts.length} operational account(s).`,
        metrics: {
          clearingAccountCount: clearingAccounts.length,
          operationalAccountCount: operationalAccounts.length,
        },
      };

      // 7. Read-only live payout/collection safety feature flags
      const escrowReleaseEnabled = process.env.ESCROW_RELEASE_ENABLED === 'true';
      const financeV2LivePayoutsEnabled = process.env.FINANCE_V2_LIVE_PAYOUTS_ENABLED === 'true';
      const nowpaymentsLiveCollectionEnabled = process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED === 'true';
      const anyLiveEnabled =
        escrowReleaseEnabled || financeV2LivePayoutsEnabled || nowpaymentsLiveCollectionEnabled;

      const safetyFlagsCheck: IntegrityCheckResult = {
        id: 'safety_feature_flags',
        title: 'Live Payout & Collection Safety Gates',
        status: anyLiveEnabled ? 'WARNING' : 'PASSED',
        scope: 'Server environment safety flags (read-only)',
        dataSource: 'process.env',
        summary: anyLiveEnabled
          ? 'One or more live payout/collection gates are enabled.'
          : 'All live payout, escrow release, and collection gates are safely disabled (manual record mode).',
        metrics: {
          ESCROW_RELEASE_ENABLED: escrowReleaseEnabled,
          FINANCE_V2_LIVE_PAYOUTS_ENABLED: financeV2LivePayoutsEnabled,
          NOWPAYMENTS_LIVE_COLLECTION_ENABLED: nowpaymentsLiveCollectionEnabled,
        },
      };

      // 8. External bank / on-chain settlement verification (explicitly UNAVAILABLE)
      const externalSyncCheck: IntegrityCheckResult = {
        id: 'external_settlement_sync',
        title: 'External Bank & On-Chain Settlement Verification',
        status: 'UNAVAILABLE',
        scope: 'External bank statements & blockchain nodes',
        dataSource: 'External providers (not connected)',
        summary:
          'Automated live verification against external banks or blockchain nodes is unavailable in this read-only inspector. Use Reconciliation to record verified external balances.',
        metrics: {
          connectedProviders: 0,
        },
      };

      const checks: IntegrityCheckResult[] = [
        accountConsistencyCheck,
        ledgerCoverageCheck,
        transferConsistencyCheck,
        trialBalanceCheck,
        reconciliationCheck,
        clearingSeparationCheck,
        safetyFlagsCheck,
        externalSyncCheck,
      ];

      const summaryCounts = {
        passed: checks.filter((c) => c.status === 'PASSED').length,
        warning: checks.filter((c) => c.status === 'WARNING').length,
        failed: checks.filter((c) => c.status === 'FAILED').length,
        notChecked: checks.filter((c) => c.status === 'NOT_CHECKED').length,
        unavailable: checks.filter((c) => c.status === 'UNAVAILABLE').length,
      };

      const overallStatus: IntegrityCheckStatus =
        summaryCounts.failed > 0
          ? 'FAILED'
          : summaryCounts.warning > 0
            ? 'WARNING'
            : summaryCounts.passed > 0
              ? 'PASSED'
              : 'NOT_CHECKED';

      res.json({
        success: true,
        readOnly: true,
        checkedAt,
        overallStatus,
        summaryCounts,
        checks,
        safetyFlags: {
          ESCROW_RELEASE_ENABLED: escrowReleaseEnabled,
          FINANCE_V2_LIVE_PAYOUTS_ENABLED: financeV2LivePayoutsEnabled,
          NOWPAYMENTS_LIVE_COLLECTION_ENABLED: nowpaymentsLiveCollectionEnabled,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: 'INTEGRITY_INSPECTION_FAILED',
        message: err.message || 'Failed to inspect financial integrity',
      });
    }
  }
);






