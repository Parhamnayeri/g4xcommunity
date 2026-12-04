/**
 * operationsRoutes.ts — Express routes for Website Phase 7: React Staff, Management & KYC Portals
 * 
 * Boundaries & Security:
 *  - Staff operational duties: Proof reviews, order pipeline monitoring, dispute queue visibility.
 *  - Management duties: Executive KPIs, order approvals, registration applications, dispute resolution.
 *  - KYC review duties: Strictly guarded by Permission.SENSITIVE_IDENTITY_REVIEW (Manager / Owner ONLY).
 *  - Strict anti self-approval on proofs, disputes, applications and KYC.
 *  - No financial payout or wallet debit triggered by operational approvals.
 */

import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import prisma from '../database/db';
import {
  requireAuth,
  requireCsrf,
  requireLivePermission,
  requireKycReviewerAccess,
  AuthenticatedRequest,
} from './middleware/auth';
import { authorize } from '../services/authorizationService';
import { Permission } from '../services/permissionTypes';
import { reviewRunProof, resolveOrderDispute, getDisputesForUser } from '../services/orderDisputeService';
import { recordStaffReview, recordAdminFinalApproval } from '../services/financeV2/g4xBoostReleaseService';
import { confirmOrderBoosterEarnings, releaseOrderBoosterEarningsImmediately } from '../services/financeV2/boosterEarningsSyncService';
import { G4XBoostReleaseStage } from '../services/financeV2/financeV2Types';
import { getSeparatedOrdersList, getCategorizedOrders, publishOrder, getOrderDiagnostics, getOrderAuditHistory, updateOrderOperationalFields } from '../services/orderLifecycleService';
import { assignOrderBoosters } from '../services/assignmentService';
import { ensureOrderTempChannel } from '../services/orderExecutionChannelService';
import { parsePresignRoles } from '../services/presignReviewService';
import { orderWorkspaceActions } from '../services/orderWorkspacePolicy';
import { reviewApplication } from '../services/registrationService';
import { publishOrRefreshOrderCard, getGlobalDiscordClient } from '../services/orderDiscordService';
import { KYC_DOCS_DIR, validateKycDocumentReference } from '../services/kycDocumentSecurity';
import { createExternalOrder } from '../services/platformOrderService';
import { validateGameAndService } from '../services/orderValidationService';
import { extractExternalOrderIdAndCleanNotes } from '../services/orderParsingUtils';
import { calculateOrderFinancialSnapshot } from '../services/financialCalculationEngine';

import { configureChannelMapping, inspectMappingConnectivity } from '../services/channelMappingConfigurationService';
import { listChannelMappings } from '../services/discordProvisioningService';
import { archiveAndCleanupExecutionChannel } from '../services/orderChannelArchiveService';

export const operationsRouter = Router();

// ─── Middleware Guards ────────────────────────────────────────────────────────

/**
 * Ensures user has live server-authoritative operational staff permissions.
 * Evaluates Permission.PROOF_REVIEW (held by staff, admin, manager, owner).
 * Rejects stale/revoked session roles immediately.
 */
async function requireLiveStaffAccess(req: Request, res: Response, next: () => void): Promise<void> {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    res.status(401).json({ error: 'AUTHENTICATION_REQUIRED', message: 'You must sign in to access staff operations.' });
    return;
  }
  const auth = await authorize(user.discordId, Permission.PROOF_REVIEW);
  if (!auth.allowed) {
    res.status(403).json({ error: 'STAFF_ACCESS_DENIED', message: 'This view is reserved for authorized staff and management.' });
    return;
  }
  next();
}

/**
 * Ensures user has live server-authoritative management oversight permissions.
 * Evaluates Permission.ORDER_VIEW_PRIVATE or AUDIT_LOG_VIEW (held by manager, admin, owner; staff excluded).
 * Rejects stale/revoked session roles immediately.
 */
async function requireLiveManagementAccess(req: Request, res: Response, next: () => void): Promise<void> {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    res.status(401).json({ error: 'AUTHENTICATION_REQUIRED', message: 'You must sign in to access management.' });
    return;
  }
  const [authPrivate, authAudit] = await Promise.all([
    authorize(user.discordId, Permission.ORDER_VIEW_PRIVATE),
    authorize(user.discordId, Permission.AUDIT_LOG_VIEW),
  ]);
  if (!authPrivate.allowed && !authAudit.allowed) {
    res.status(403).json({ error: 'MANAGEMENT_ACCESS_DENIED', message: 'This view requires Manager, Admin, or Owner oversight privileges.' });
    return;
  }
  next();
}

// Aliases for compatibility
const requireStaffAccess = requireLiveStaffAccess;
const requireManagementAccess = requireLiveManagementAccess;

// ═════════════════════════════════════════════════════════════════════════════
// 1. STAFF PORTAL ENDPOINTS (/api/staff/*)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /staff/overview — Summary metrics and personal operational overview for Staff
 */
operationsRouter.get('/staff/overview', requireAuth, requireStaffAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const userRoleKeys = (user.userRoles?.map((r) => r.roleKey) || []).map((r) => r.toLowerCase());

    const [pendingProofsCount, activeDisputesCount, pendingStaffReviewOrdersCount, recentStaffAuditLogs] = await Promise.all([
      prisma.runProof.count({ where: { status: 'pending' } }),
      prisma.orderDispute.count({ where: { status: { in: ['open', 'under_review', 'waiting_for_evidence'] } } }),
      prisma.g4XBoostReleaseTracker.count({ where: { stage: 'proof_submitted', staffReviewedAt: null } }),
      prisma.auditLog.findMany({
        where: {
          actorId: user.discordId,
          action: { in: ['RUN_PROOF_REVIEWED', 'ORDER_STAFF_REVIEWED', 'DISPUTE_NOTES_ADDED', 'DISPUTE_EVIDENCE_REQUESTED'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    res.json({
      success: true,
      user: {
        discordId: user.discordId,
        username: user.username,
        displayName: user.displayName,
        roles: userRoleKeys,
        isManagerOrAdmin: userRoleKeys.some((r) => ['owner', 'manager', 'admin'].includes(r)),
      },
      metrics: {
        pendingProofsCount,
        activeDisputesCount,
        pendingStaffReviewOrdersCount,
      },
      recentActivity: recentStaffAuditLogs.map((log: any) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        reason: log.reason,
        createdAt: log.createdAt,
      })),
    });
  } catch (err: any) {
    console.error('[Operations] Staff overview error:', err);
    res.status(500).json({ error: 'Failed to fetch staff operational overview' });
  }
});

/**
 * GET /staff/pending-proofs — Paginated list of completion proofs awaiting staff review
 */
operationsRouter.get('/staff/pending-proofs', requireAuth, requireStaffAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const skip = (page - 1) * limit;
    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const where: any = { status: 'pending' };
    if (search) {
      where.OR = [
        { evidenceUrl: { contains: search } },
        { description: { contains: search } },
        { submittedBy: { username: { contains: search } } },
        { run: { order: { orderRef: { contains: search } } } },
      ];
    }

    const [total, proofs] = await Promise.all([
      prisma.runProof.count({ where }),
      prisma.runProof.findMany({
        where,
        include: {
          submittedBy: {
            select: { discordId: true, username: true, displayName: true },
          },
          run: {
            include: {
              order: {
                select: {
                  id: true,
                  orderRef: true,
                  orderName: true,
                  gameSlug: true,
                  creatorType: true,
                  status: true,
                  boosterPoolMinor: true,
                },
              },
            },
          },
        },
        orderBy: { submittedAt: 'asc' },
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    res.json({
      success: true,
      page,
      limit,
      total,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      proofs: proofs.map((p) => ({
        id: p.id,
        runId: p.runId,
        runNumber: p.run.runNumber,
        orderId: p.run.orderId,
        orderRef: p.run.order.orderRef,
        orderName: p.run.order.orderName,
        game: p.run.order.gameSlug,
        gameSlug: p.run.order.gameSlug,
        service: 'Boost Run',
        creatorType: p.run.order.creatorType,
        proofType: p.proofType,
        evidenceUrl: p.evidenceUrl,
        description: p.description,
        notes: null,
        status: p.status,
        submittedAt: p.submittedAt,
        createdAt: p.submittedAt ? p.submittedAt.toISOString() : new Date().toISOString(),
        submittedBy: {
          id: p.submittedBy.discordId,
          discordId: p.submittedBy.discordId,
          username: p.submittedBy.username,
          displayName: p.submittedBy.displayName,
        },
      })),
    });
  } catch (err: any) {
    console.error('[Operations] Fetch pending proofs error:', err);
    res.status(500).json({ error: 'Failed to fetch pending proofs' });
  }
});

/**
 * POST /staff/proofs/:id/review — Review and approve/reject a run completion proof
 */
operationsRouter.post('/staff/proofs/:id/review', requireAuth, requireStaffAccess, requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const proofId = Number(req.params.id);
    if (isNaN(proofId) || proofId <= 0) {
      res.status(400).json({ error: 'INVALID_PROOF_ID', message: 'Valid proof ID required' });
      return;
    }

    const rawDecision = req.body.decision || req.body.action;
    const decision = rawDecision === 'approved' ? 'approve' : rawDecision === 'rejected' ? 'reject' : rawDecision;
    const notes = req.body.reviewNotes || req.body.notes;

    if (!['approve', 'reject'].includes(decision)) {
      res.status(400).json({ error: 'INVALID_DECISION', message: "Decision must be 'approve' or 'reject'" });
      return;
    }

    const existingProof = await prisma.runProof.findUnique({ where: { id: proofId } });
    if (!existingProof) {
      res.status(404).json({ error: 'PROOF_NOT_FOUND', message: `RunProof #${proofId} not found` });
      return;
    }

    if (existingProof.submittedById === user.discordId) {
      res.status(403).json({ error: 'CANNOT_REVIEW_OWN_PROOF', message: 'Submitters cannot review or approve their own completion proof.' });
      return;
    }

    if (existingProof.status !== 'pending') {
      res.status(400).json({ error: 'PROOF_ALREADY_REVIEWED', message: `Proof #${proofId} has already been reviewed (status: ${existingProof.status})` });
      return;
    }

    const reviewed = await reviewRunProof({
      proofId,
      reviewerId: user.discordId,
      decision,
      reviewNotes: notes?.trim() || null,
      discordClient: getGlobalDiscordClient(),
    });

    res.json({
      success: true,
      message: `Proof #${proofId} has been successfully ${decision}d.`,
      proof: reviewed,
    });
  } catch (err: any) {
    const status = err.code === 'SELF_APPROVAL_PROHIBITED' ? 403 : err.name === 'DomainError' ? 400 : 500;
    res.status(status).json({ error: err.code || 'REVIEW_FAILED', message: err.message || 'Proof review failed' });
  }
});

/**
 * POST /staff/orders/:id/review — Staff review of completed boost order run
 */
operationsRouter.post('/staff/orders/:id/review', requireAuth, requireStaffAccess, requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const orderId = Number(req.params.id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'INVALID_ORDER_ID', message: 'Valid order ID required' });
      return;
    }

    const { notes } = req.body;
    const tracker = await recordStaffReview(orderId, user.discordId, notes);

    res.json({
      success: true,
      message: `Order #${orderId} marked as staff-reviewed. Awaiting final administrative approval.`,
      tracker,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'STAFF_REVIEW_FAILED', message: err.message || 'Staff order review failed' });
  }
});

/**
 * GET /staff/disputes — Paginated disputes queue for staff members
 */
operationsRouter.get('/staff/disputes', requireAuth, requireStaffAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;
    const statusFilter = req.query.status ? String(req.query.status).trim() : undefined;

    const where: any = {};
    if (statusFilter && statusFilter !== 'all') {
      where.status = statusFilter;
    }

    const [total, rawDisputes] = await Promise.all([
      prisma.orderDispute.count({ where }),
      prisma.orderDispute.findMany({
        where,
        include: {
          openedBy: { select: { discordId: true, username: true, displayName: true } },
          assignedReviewer: { select: { discordId: true, username: true, displayName: true } },
          order: { select: { id: true, orderRef: true, gameSlug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    const disputes = rawDisputes.map((d: any) => ({
      id: d.id,
      orderId: d.orderId,
      orderRef: d.order?.orderRef,
      gameSlug: d.order?.gameSlug,
      disputeType: d.disputeType,
      status: d.status,
      description: d.description,
      evidenceUrls: [],
      openedBy: {
        id: d.openedBy?.discordId || d.openedById,
        username: d.openedBy?.username || 'Unknown',
        displayName: d.openedBy?.displayName || null,
      },
      assignedStaffId: d.assignedReviewerId,
      resolutionNotes: d.resolutionNotes,
      resolvedAt: d.resolvedAt,
      createdAt: d.createdAt,
    }));

    res.json({
      success: true,
      page,
      limit,
      total,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      disputes,
    });
  } catch (err: any) {
    console.error('[Operations] Staff disputes error:', err);
    res.status(500).json({ error: 'Failed to fetch staff disputes' });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. MANAGEMENT PORTAL ENDPOINTS (/api/management/*)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /management/overview — Executive operational dashboard with real KPIs and pipeline health
 */
operationsRouter.get('/management/overview', requireAuth, requireManagementAccess, async (_req: Request, res: Response): Promise<void> => {
  try {
    const [categorized, g4xOrdersCount, advOrdersCount, pendingAppsCount, pendingKycCount, openDisputesCount, activeBoostersCount, activeReservationsCount, recentPlatformAuditLogs] = await Promise.all([
      getCategorizedOrders({}),
      prisma.order.count({ where: { creatorType: 'g4x' } }),
      prisma.order.count({ where: { creatorType: 'advertiser' } }),
      prisma.registrationApplication.count({ where: { status: { in: ['pending', 'under_review', 'info_requested'] } } }),
      prisma.registrationApplication.count({
        where: {
          category: { in: ['pilot', 'exchanger'] },
          status: { in: ['pending', 'under_review', 'info_requested', 'awaiting_identity_verification'] },
        },
      }),
      prisma.orderDispute.count({ where: { status: { in: ['open', 'under_review', 'waiting_for_evidence'] } } }),
      prisma.userRole.count({ where: { roleKey: 'booster' } }),
      prisma.boosterReservation.count({ where: { status: 'active' } }),
      prisma.auditLog.findMany({
        where: {
          action: { in: ['ORDER_ADMIN_APPROVED', 'ORDER_PUBLISHED', 'REGISTRATION_APPLICATION_REVIEWED', 'DISPUTE_RESOLVED', 'PILOT_VERIFICATION_REVIEWED'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const totalActiveOrders =
      (categorized.counts.pending_payment || 0) +
      (categorized.counts.publishable || 0) +
      (categorized.counts.published || 0) +
      (categorized.counts.in_progress || 0) +
      (categorized.counts.proof_review || 0);

    const auditTrailList = recentPlatformAuditLogs.map((log: any) => ({
      id: log.id,
      actorId: log.actorId,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      reason: log.reason,
      createdAt: log.createdAt,
    }));

    res.json({
      success: true,
      kpis: {
        activeOrdersCount: totalActiveOrders,
        externalOrdersCount: g4xOrdersCount,
        advertiserOrdersCount: advOrdersCount,
        openDisputesCount,
        pendingProofsCount: 0,
        pendingApplicationsCount: pendingAppsCount,
        pendingKycVerificationsCount: pendingKycCount,
        totalActiveBoosters: activeBoostersCount,
      },
      pipeline: {
        counts: categorized.counts,
        g4xOrdersCount,
        advertiserOrdersCount: advOrdersCount,
      },
      capacity: {
        activeBoostersCount,
        activeReservationsCount,
      },
      queues: {
        pendingRegistrationApplicationsCount: pendingAppsCount,
        pendingKycCount,
        openDisputesCount,
      },
      recentManagementAudit: auditTrailList,
      recentAuditTrail: auditTrailList,
    });
  } catch (err: any) {
    console.error('[Operations] Management overview error:', err);
    res.status(500).json({ error: 'Failed to fetch management overview' });
  }
});

/**
 * GET /management/orders and /staff/orders — Separated order pipeline (G4X vs Advertiser) with pagination & filters
 */
operationsRouter.get(['/management/orders', '/staff/orders'], requireAuth, requireLivePermission([Permission.ORDER_VIEW_PRIVATE, Permission.ORDER_VIEW_PERMITTED]), async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const tab = req.query.tab === 'advertiser' ? 'advertiser' : 'g4x';

    const result = await getSeparatedOrdersList({
      tab,
      origin: tab as any,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 15,
      search: req.query.search ? String(req.query.search) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
      gameSlug: req.query.gameSlug ? String(req.query.gameSlug) : undefined,
      source: req.query.source ? String(req.query.source) : undefined,
      startDate: req.query.startDate ? String(req.query.startDate) : undefined,
      endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      user: {
        discordId: user.discordId,
        userRoles: user.userRoles || [],
      },
    });

    res.json(result);
  } catch (err: any) {
    console.error('[Operations] Management orders error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch management orders' });
  }
});

/** A single authorized details contract shared by Staff, Management, Admin and Owner. */
operationsRouter.get(['/management/orders/:id', '/staff/orders/:id'], requireAuth, requireLivePermission([Permission.ORDER_VIEW_PRIVATE, Permission.ORDER_VIEW_PERMITTED]), async (req: Request, res: Response): Promise<void> => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    res.status(400).json({ error: 'INVALID_ORDER_ID' }); return;
  }
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        requiredRoles: true,
        assignments: { include: { user: { select: { username: true, displayName: true } } }, orderBy: { assignedAt: 'desc' } },
        presigns: { where: { status: 'registered' }, include: { user: { select: { username: true, displayName: true } } } },
        runs: { include: { proofs: { include: {
          submittedBy: { select: { username: true } }, reviewedBy: { select: { username: true } },
        } } }, orderBy: { runNumber: 'asc' } },
        disputes: { orderBy: { createdAt: 'desc' } }, escrowHolds: true, boostReleaseTracker: true, orderChannels: true,
      },
    });
    if (!order) { res.status(404).json({ error: 'ORDER_NOT_FOUND' }); return; }
    const actorId = (req as AuthenticatedRequest).user.discordId;
    const permissions = new Set<Permission>();
    for (const permission of [Permission.ORDER_PUBLISH, Permission.ORDER_CANCEL, Permission.ORDER_PAYMENT_VERIFY, Permission.ORDER_ASSIGN, Permission.PROOF_REVIEW, Permission.ORDER_FINAL_APPROVE, Permission.AUDIT_LOG_VIEW, Permission.ORDER_EDIT_OPERATIONAL]) {
      if ((await authorize(actorId, permission)).allowed) permissions.add(permission);
    }
    const diagnostics = await getOrderDiagnostics(orderId);
    const auditLogs = permissions.has(Permission.AUDIT_LOG_VIEW) ? await getOrderAuditHistory(orderId) : [];

    const effectiveExecutionChannelId =
      order.executionChannelId ||
      order.orderChannels?.find(
        (oc: any) => oc.channelType === 'execution' && oc.status === 'active'
      )?.discordChannelId ||
      null;

    const guildId =
      process.env.DISCORD_GUILD_ID ||
      order.orderChannels?.find((oc: any) => oc.discordGuildId)?.discordGuildId ||
      '';

    const discordChannelUrl =
      effectiveExecutionChannelId && guildId
        ? `https://discord.com/channels/${guildId}/${effectiveExecutionChannelId}`
        : null;

    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, order: {
      ...diagnostics,
      orderMode: order.orderMode, platformFeeUsd: (order.platformFeeMinor / 100).toFixed(2),
      advertiserFeeUsd: (order.advertiserFeeMinor / 100).toFixed(2),
      customerId: order.customerId, advertiserId: order.advertiserId,
      notes: order.notes, externalOrderId: order.externalOrderId,
      title: order.title || order.orderName || null,
      orderName: order.title || order.orderName || null,
      boostModel: order.boostModel || null,
      vpnRequirement: order.vpnRequirement || null,
      boostSpecs: order.boostSpecsJson ? (() => { try { return JSON.parse(order.boostSpecsJson); } catch { return null; } })() : null,
      boostSpecsJson: order.boostSpecsJson || null,
      discordChannelId: order.discordChannelId,
      executionChannelId: effectiveExecutionChannelId,
      reviewChannelId: order.reviewChannelId,
      executionChannelUrl: discordChannelUrl,
      discordChannelUrl: discordChannelUrl,
      requiredRoles: order.requiredRoles, assignments: order.assignments, presigns: order.presigns,
      runs: order.runs, disputes: order.disputes, escrowHolds: order.escrowHolds,
      boostReleaseTracker: order.boostReleaseTracker,
      authorizedActions: orderWorkspaceActions(order, permissions, diagnostics.isPublishable),
      auditAvailable: permissions.has(Permission.AUDIT_LOG_VIEW), auditLogs,
    } });
  } catch (err: any) {
    res.status(500).json({ error: 'ORDER_DETAILS_FAILED', message: err.message });
  }
});

/**
 * PATCH & POST /management/orders/:id/operational — Edit permitted operational order fields with immutable audit history
 */
const handleOperationalOrderEdit = async (req: Request, res: Response): Promise<void> => {
  const orderId = Number(req.params.id);
  const { notes, externalOrderId, reason } = req.body;
  const actorId = (req as AuthenticatedRequest).user.discordId;

  try {
    const result = await updateOrderOperationalFields({
      orderId,
      actorId,
      fields: { notes, externalOrderId },
      reason,
    });
    res.json(result);
  } catch (err: any) {
    const status = err.code === 'NOT_FOUND' ? 404 : 400;
    res.status(status).json({ error: err.message || 'Failed to update order operational fields' });
  }
};

operationsRouter.patch('/management/orders/:id/operational', requireAuth, requireLivePermission(Permission.ORDER_EDIT_OPERATIONAL), requireCsrf, handleOperationalOrderEdit);
operationsRouter.post('/management/orders/:id/operational', requireAuth, requireLivePermission(Permission.ORDER_EDIT_OPERATIONAL), requireCsrf, handleOperationalOrderEdit);

const ALLOWED_ORDER_STATUSES = [
  'open_presign',
  'assigned',
  'in_progress',
  'pending_review',
  'completed',
  'waiting_for_confirm',
  'warranty',
  'done',
  'disputed',
  'cancelled',
];

/**
 * POST /management/orders/:id/status — Admin & Staff order lifecycle and status management
 */
operationsRouter.post(
  '/management/orders/:id/status',
  requireAuth,
  requireLivePermission([Permission.ORDER_EDIT_OPERATIONAL, Permission.ORDER_FINAL_APPROVE]),
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    const orderId = Number(req.params.id);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'INVALID_ORDER_ID' });
      return;
    }

    const { status: targetStatus, notes } = req.body;
    if (!targetStatus || !ALLOWED_ORDER_STATUSES.includes(targetStatus)) {
      res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Status must be one of: ${ALLOWED_ORDER_STATUSES.join(', ')}`,
      });
      return;
    }

    const actorId = (req as AuthenticatedRequest).user.discordId;

    try {
      const existing = await prisma.order.findUnique({
        where: { id: orderId },
        include: { assignments: { where: { status: 'assigned' } } },
      });

      if (!existing) {
        res.status(404).json({ error: 'ORDER_NOT_FOUND' });
        return;
      }

      const previousStatus = existing.status;

      // Update order status atomically
      await prisma.$transaction(async (tx) => {
        const updateData: any = {
          status: targetStatus,
        };

        if ((targetStatus === 'completed' || targetStatus === 'done') && !existing.completedAt) {
          updateData.completedAt = new Date();
        }

        // When order reaches 'done' or 'completed': escrow is removed, booster earnings are immediately released to available balance
        if ((targetStatus === 'done' || targetStatus === 'completed') && existing.creatorType === 'g4x') {
          await tx.g4XBoostReleaseTracker.upsert({
            where: { orderId },
            update: {
              stage: G4XBoostReleaseStage.AVAILABLE,
              isReleased: true,
              releasedAt: new Date(),
              adminFinalApprovedAt: new Date(),
              adminFinalApprovedBy: actorId,
              holdDurationHours: 0,
              holdExpiresAt: null,
              notes: notes ? `Transitioned to ${targetStatus}: ${notes}` : `Transitioned to ${targetStatus} (Instant release - escrow disabled)`,
            },
            create: {
              orderId,
              stage: G4XBoostReleaseStage.AVAILABLE,
              isReleased: true,
              releasedAt: new Date(),
              adminFinalApprovedAt: new Date(),
              adminFinalApprovedBy: actorId,
              holdDurationHours: 0,
              holdExpiresAt: null,
              notes: notes ? `Transitioned to ${targetStatus}: ${notes}` : `Transitioned to ${targetStatus} (Instant release - escrow disabled)`,
            },
          });

          // Mark any escrow_lock entries as released immediately
          await tx.ledgerTransaction.updateMany({
            where: { orderId, entryType: 'escrow_lock' },
            data: {
              status: 'released',
              releaseAt: new Date(),
            },
          });
        }

        if (targetStatus === 'cancelled') {
          await tx.boosterReservation.updateMany({
            where: { orderId, status: 'active' },
            data: {
              status: 'cancelled',
              releaseReason: notes || 'Cancelled via status transition',
              releasedAt: new Date(),
            },
          });
        }

        await tx.order.update({
          where: { id: orderId },
          data: updateData,
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'ORDER_STATUS_CHANGED',
            entityType: 'Order',
            entityId: String(orderId),
            previousValues: JSON.stringify({ status: previousStatus }),
            newValues: JSON.stringify({ status: targetStatus, notes: notes || null }),
            reason: notes || `Order status updated to ${targetStatus}`,
            isSuccess: true,
          },
        });
      });

      // Confirm & immediately release booster earnings directly into available balance (withdrawable right away)
      if (targetStatus === 'done' || targetStatus === 'completed') {
        try {
          await releaseOrderBoosterEarningsImmediately(orderId, actorId);
        } catch (syncErr: any) {
          console.warn(`[Operations] Error releasing booster earnings for order #${orderId}:`, syncErr);
        }
      }

      // If transitioning to assigned or in_progress, ensure temp channel exists automatically
      let channelResult: any = null;
      if (['assigned', 'in_progress'].includes(targetStatus)) {
        try {
          channelResult = await ensureOrderTempChannel(orderId, { actorId });
        } catch (chanErr: any) {
          console.warn(`[Operations] Error ensuring temp channel for order #${orderId}:`, chanErr);
        }
      }

      // If transitioning to waiting_for_confirm, warranty, done, or completed:
      // Automatically archive all execution channel images to a ZIP and delete the coordination channel
      let archiveResult: any = null;
      if (['waiting_for_confirm', 'warranty', 'done', 'completed'].includes(targetStatus)) {
        try {
          archiveResult = await archiveAndCleanupExecutionChannel(orderId, getGlobalDiscordClient(), actorId);
        } catch (archiveErr: any) {
          console.warn(`[Operations] Error archiving channel for order #${orderId}:`, archiveErr);
        }
      }

      // Refresh public Discord card
      try {
        await publishOrRefreshOrderCard(getGlobalDiscordClient(), orderId);
      } catch (cardErr: any) {
        console.warn(`[Operations] Error refreshing Discord card for order #${orderId}:`, cardErr);
      }

      res.json({
        success: true,
        orderId,
        previousStatus,
        status: targetStatus,
        channelCreated: channelResult?.isNew || false,
        channelId: channelResult?.channelId || null,
        channelUrl: channelResult?.channelUrl || null,
        archive: archiveResult || null,
        message: `Order #${orderId} status changed from '${previousStatus}' to '${targetStatus}'.`,
      });
    } catch (err: any) {
      console.error('[Operations] Failed to update order status:', err);
      res.status(500).json({ error: 'STATUS_UPDATE_FAILED', message: err.message });
    }
  }
);

/**
 * POST /management/orders/:id/ensure-channel — Manually ensure or synchronize temporary Discord coordination channel
 */
operationsRouter.post(
  '/management/orders/:id/ensure-channel',
  requireAuth,
  requireLivePermission([Permission.ORDER_ASSIGN, Permission.ORDER_EDIT_OPERATIONAL, Permission.ORDER_VIEW_PERMITTED]),
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    const orderId = Number(req.params.id);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'INVALID_ORDER_ID' });
      return;
    }

    try {
      const actorId = (req as AuthenticatedRequest).user.discordId;
      const result = await ensureOrderTempChannel(orderId, { actorId });
      if (!result.success) {
        res.status(400).json({
          error: 'CHANNEL_PROVISION_FAILED',
          message: result.warning || result.error || 'Failed to create temporary Discord coordination channel.',
        });
        return;
      }

      res.json({
        success: true,
        channelId: result.channelId,
        channelUrl: result.channelUrl,
        isNew: result.isNew,
        message: result.isNew ? 'Discord coordination channel created.' : 'Discord coordination channel synchronized.',
      });
    } catch (err: any) {
      console.error('[Operations] Failed to ensure order Discord channel:', err);
      res.status(500).json({ error: 'CHANNEL_PROVISION_FAILED', message: err.message });
    }
  }
);

/**
 * POST /management/orders/create — Internal / Management G4X Order Creation (Web + Bot Sync)
 */
operationsRouter.post(
  '/management/orders/create',
  requireAuth,
  requireLivePermission(Permission.ORDER_CREATE_INTERNAL),
  requireCsrf,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const actorId = (req as AuthenticatedRequest).user.discordId;
      const {
        title,
        boostModel,
        vpnRequirement,
        boostSpecs,
        gameSlug,
        serviceId,
        amountUsd,
        boosterPoolUsd,
        orderType = 'group',
        orderMode,
        runsCount = 1,
        notes,
        externalOrderId,
        mythicKeyLevel,
        dungeonName,
        vpnLocation,
        sourcePlatform = 'direct',
        platformAccountId,
        platformAccountRef,
        sourceAmountType = 'gross_sale',
        currency = 'USD',
      } = req.body;

      if (!gameSlug || !serviceId || typeof amountUsd !== 'number' || amountUsd <= 0) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Valid gameSlug, serviceId, and positive amountUsd are required.' });
        return;
      }

      const grossCents = Math.round(amountUsd * 100);

      // Explicit booster pool validation guardrail
      let boosterPoolMinor: number | undefined;
      if (boosterPoolUsd !== undefined && boosterPoolUsd !== null && boosterPoolUsd !== '') {
        const poolNum = typeof boosterPoolUsd === 'number' ? boosterPoolUsd : parseFloat(String(boosterPoolUsd));
        if (isNaN(poolNum) || poolNum <= 0) {
          res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Booster pool must be a positive number greater than zero.' });
          return;
        }
        boosterPoolMinor = Math.round(poolNum * 100);
        if (boosterPoolMinor > grossCents) {
          res.status(400).json({
            error: 'VALIDATION_ERROR',
            message: `Booster pool ($${(boosterPoolMinor / 100).toFixed(2)}) cannot exceed total order amount ($${(grossCents / 100).toFixed(2)}).`,
          });
          return;
        }
      }

      // Parse externalOrderId and title from notes (<#ORDERID>, <t="...">) or explicit fields
      const { externalOrderId: parsedOrderId, title: parsedTitle, cleanNotes } = extractExternalOrderIdAndCleanNotes(
        notes,
        externalOrderId,
        title
      );

      // Handle External Platform Order (G2G, SkyCoach, Eldorado, Kingboost, Overgear)
      if (sourcePlatform && sourcePlatform !== 'direct') {
        const externalOrder = await createExternalOrder({
          title: parsedTitle || undefined,
          boostModel: boostModel || undefined,
          vpnRequirement: vpnRequirement || undefined,
          boostSpecs: boostSpecs || undefined,
          gameSlug,
          serviceId: Number(serviceId),
          amountMinor: grossCents,
          boosterPoolMinor,
          sourcePlatform,
          platformAccountId: platformAccountId ? Number(platformAccountId) : undefined,
          platformAccountRef: platformAccountRef || undefined,
          sourceAmountType: sourceAmountType === 'platform_net' ? 'platform_net' : 'gross_sale',
          orderType,
          notes: cleanNotes || undefined,
          externalOrderId: parsedOrderId || undefined,
          actorId,
          currency,
        });

        res.json({ success: true, order: externalOrder, message: `External order created on ${sourcePlatform}.` });
        return;
      }

      // Handle Direct G4X Order
      const { game, service } = await validateGameAndService(gameSlug, Number(serviceId), orderMode);
      const effectiveBoosterPoolMinor = boosterPoolMinor !== undefined ? boosterPoolMinor : grossCents;
      const platformFeeMinor = Math.max(0, grossCents - effectiveBoosterPoolMinor);

      const orderRef = `ORD_DIR_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const effectiveOrderMode = orderMode || (service.serviceMode === 'pilot' ? 'pilot' : 'non_pilot');

      const ord = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            orderRef,
            externalOrderId: parsedOrderId || null,
            title: parsedTitle || null,
            orderName: parsedTitle || null,
            boostModel: boostModel || null,
            vpnRequirement: vpnRequirement || null,
            boostSpecsJson: boostSpecs ? JSON.stringify(boostSpecs) : null,
            gameSlug,
            serviceId: Number(serviceId),
            creatorId: actorId,
            creatorType: 'g4x',
            sourceType: 'direct',
            orderType,
            orderMode: effectiveOrderMode,
            currency: currency.toUpperCase(),
            grossAmountMinor: grossCents,
            platformFeeMinor,
            advertiserFeeMinor: 0,
            boosterPoolMinor: effectiveBoosterPoolMinor,
            paymentStatus: 'verified',
            status: 'open_presign',
            paymentVerifiedBy: actorId,
            paymentVerifiedAt: new Date(),
            notes: [
              cleanNotes || null,
              mythicKeyLevel ? `[Mythic+ Key: +${mythicKeyLevel}]` : null,
              dungeonName ? `[Dungeon: ${dungeonName}]` : null,
              vpnLocation ? `[VPN: ${vpnLocation}]` : null,
            ].filter(Boolean).join(' ') || null,
            ...(mythicKeyLevel
              ? {
                  keyRequirements: {
                    create: [
                      {
                        keyLevel: Number(mythicKeyLevel),
                        dungeonName: dungeonName || null,
                        isMandatory: true,
                      },
                    ],
                  },
                }
              : {}),
            runs: {
              create: Array.from({ length: Math.max(1, Number(runsCount) || 1) }, (_, i) => ({
                runNumber: i + 1,
                status: 'pending',
              })),
            },
            ...(service.gameSlug === 'wow_midnight' && orderType === 'group'
              ? {
                  requiredRoles: {
                    create: [
                      { roleName: 'tank', quantity: 1 },
                      { roleName: 'healer', quantity: 1 },
                      { roleName: 'dps', quantity: 3 },
                    ],
                  },
                }
              : effectiveOrderMode === 'pilot'
              ? {
                  requiredRoles: {
                    create: [{ roleName: 'pilot', quantity: 1 }],
                  },
                }
              : {}),
          },
          include: {
            game: true,
            service: true,
            requiredRoles: true,
            runs: true,
          },
        });

        await calculateOrderFinancialSnapshot(
          {
            orderId: created.id,
            sourcePlatform: 'direct',
            sourceAmountType: 'gross_sale',
            sourceAmountMinor: grossCents,
            explicitBoosterPoolMinor: effectiveBoosterPoolMinor,
            currency: currency.toUpperCase(),
            gameSlug,
            notes: cleanNotes || undefined,
            actorId,
            allowProvisional: true,
          },
          tx
        );

        await tx.auditLog.create({
          data: {
            actorId,
            action: 'ORDER_CREATED_INTERNAL',
            entityType: 'Order',
            entityId: String(created.id),
            reason: 'Internal G4X order created via operations workspace',
            newValues: JSON.stringify({ orderRef, grossCents, boosterPoolMinor: effectiveBoosterPoolMinor, gameSlug }),
            isSuccess: true,
          },
        });

        return created;
      });

      // Synchronize with Discord board
      try {
        await publishOrRefreshOrderCard(getGlobalDiscordClient(), ord.id);
      } catch (err: any) {
        console.warn(`[Operations] Discord card sync notice for order #${ord.id}:`, err?.message || err);
      }

      res.json({
        success: true,
        order: ord,
        message: `Order #${ord.id} (${ord.orderRef}) created and verified successfully.`,
      });
    } catch (err: any) {
      console.error('[Operations] Order creation failed:', err);
      res.status(400).json({ error: 'ORDER_CREATION_FAILED', message: err?.message || 'Order creation failed' });
    }
  }
);

/**
 * GET /management/approved-boosters — List approved boosters/pilots for direct assignment
 */
operationsRouter.get(
  '/management/approved-boosters',
  requireAuth,
  requireLivePermission(Permission.ORDER_ASSIGN),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const gameSlug = typeof req.query.gameSlug === 'string' ? req.query.gameSlug : undefined;
      const users = await prisma.user.findMany({
        where: {
          isActive: true,
          OR: [
            { userRoles: { some: { roleKey: { in: ['booster', 'pilot'] } } } },
            { gameApprovals: { some: { status: 'approved' } } },
          ],
        },
        select: {
          discordId: true,
          username: true,
          displayName: true,
          userRoles: { select: { roleKey: true } },
          gameApprovals: {
            where: gameSlug ? { gameSlug, status: 'approved' } : { status: 'approved' },
            select: { gameSlug: true, approvalType: true, status: true },
          },
          reservations: {
            where: { status: 'active' },
            select: { orderId: true },
          },
        },
        orderBy: { username: 'asc' },
      });

      const boosters = users.map((u) => ({
        userId: u.discordId,
        username: u.username,
        displayName: u.displayName || u.username,
        roles: u.userRoles.map((r) => r.roleKey),
        hasActiveReservation: u.reservations.length > 0,
        activeOrderId: u.reservations[0]?.orderId || null,
        approvals: u.gameApprovals,
      }));

      res.json({ boosters });
    } catch (err: any) {
      res.status(500).json({ error: 'FAILED_TO_FETCH_BOOSTERS', message: err.message });
    }
  }
);

/** Select registered applicants or assign approved boosters directly; existing assignment engine owns approvals, reservations and Discord updates. */
operationsRouter.post('/management/orders/:id/assign', requireAuth, requireLivePermission(Permission.ORDER_ASSIGN), requireCsrf, async (req: Request, res: Response): Promise<void> => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || !Array.isArray(req.body.candidates) || !req.body.candidates.length || req.body.candidates.length > 40) {
    res.status(400).json({ error: 'INVALID_ASSIGNMENT' }); return;
  }
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: {
      requiredRoles: true, assignments: { where: { status: { in: ['assigned', 'accepted'] } } }, service: true,
    } });
    if (!order) { res.status(404).json({ error: 'ORDER_NOT_FOUND' }); return; }
    if (!['open_presign', 'presign_closed'].includes(order.status) || !['verified', 'unneeded'].includes(order.paymentStatus)) {
      res.status(400).json({ error: 'ORDER_NOT_ASSIGNABLE' }); return;
    }
    const candidates = [];
    for (const candidate of req.body.candidates) {
      if (candidate.claimId) {
        if (!Number.isSafeInteger(candidate.claimId) || typeof candidate?.assignedRole !== 'string') throw new Error('INVALID_CANDIDATE');
        const claim = await prisma.orderPresign.findFirst({ where: { id: candidate.claimId, orderId, status: 'registered' } });
        if (!claim || !parsePresignRoles(claim.registeredRole).includes(candidate.assignedRole)) throw new Error('INVALID_REGISTERED_ROLE');
        candidates.push({ claimId: claim.id, userId: claim.userId, assignedRole: candidate.assignedRole });
      } else {
        if (typeof candidate?.userId !== 'string' || !candidate.userId || typeof candidate?.assignedRole !== 'string') throw new Error('INVALID_CANDIDATE');
        candidates.push({ userId: candidate.userId, assignedRole: candidate.assignedRole });
      }
    }
    if (new Set(candidates.map(c => c.userId)).size !== candidates.length) throw new Error('DUPLICATE_BOOSTER');
    const requireCompleteRegisteredRoster = req.body.requireCompleteRegisteredRoster === true;
    const result = await assignOrderBoosters({
      orderId,
      actorId: (req as AuthenticatedRequest).user.discordId,
      candidates,
      requireCompleteRegisteredRoster,
      discordClient: getGlobalDiscordClient(),
    });
    res.json({ ...result, message: 'Roster assigned. Check Discord channel and board state for synchronization.' });
  } catch (err: any) {
    res.status(400).json({ error: 'ASSIGNMENT_FAILED', message: err.message });
  }
});

/** Refresh only an already published, funded order; public claims remain controlled by the existing card builder. */
operationsRouter.post('/management/orders/:id/refresh-discord', requireAuth, requireLivePermission(Permission.ORDER_PUBLISH), requireCsrf, async (req: Request, res: Response): Promise<void> => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) { res.status(400).json({ error: 'INVALID_ORDER_ID' }); return; }
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) { res.status(404).json({ error: 'ORDER_NOT_FOUND' }); return; }
    if (!order.discordMessageId || !order.discordChannelId || ['completed', 'cancelled'].includes(order.status) || !['verified', 'unneeded'].includes(order.paymentStatus)) {
      res.status(400).json({ error: 'ORDER_NOT_REFRESHABLE' }); return;
    }
    const result = await publishOrRefreshOrderCard(getGlobalDiscordClient(), orderId);
    if (!result.success) { res.status(400).json({ error: 'DISCORD_SYNC_FAILED', message: result.error }); return; }
    await prisma.auditLog.create({ data: {
      actorId: (req as AuthenticatedRequest).user.discordId, action: 'ORDER_DISCORD_REFRESHED', entityType: 'Order', entityId: String(orderId),
      reason: 'Refresh existing order card from the React workspace', newValues: JSON.stringify(result),
    } });
    res.json({ ...result, message: 'Discord order card synchronized.' });
  } catch (err: any) { res.status(400).json({ error: 'DISCORD_SYNC_FAILED', message: err.message }); }
});

/**
 * POST /management/orders/:id/approve — Management final operational approval of completed boost
 */
operationsRouter.post('/management/orders/:id/approve', requireAuth, requireLivePermission(Permission.ORDER_FINAL_APPROVE), requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const orderId = Number(req.params.id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'INVALID_ORDER_ID', message: 'Valid order ID required' });
      return;
    }

    const { notes } = req.body;
    const tracker = await recordAdminFinalApproval(orderId, user.discordId, notes);

    res.json({
      success: true,
      message: `Order #${orderId} has been given final operational approval.`,
      tracker,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'APPROVAL_FAILED', message: err.message || 'Admin final approval failed' });
  }
});

/**
 * POST /management/orders/:id/publish — Publish validated order to Discord Orders Board
 */
operationsRouter.post('/management/orders/:id/publish', requireAuth, requireLivePermission(Permission.ORDER_PUBLISH), requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const orderId = Number(req.params.id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'INVALID_ORDER_ID', message: 'Valid order ID required' });
      return;
    }

    const result = await publishOrder(orderId, user.discordId, getGlobalDiscordClient());
    res.json({
      success: true,
      message: `Order #${orderId} published to Discord Orders Board.`,
      channelId: (result as any).channelId,
      messageId: (result as any).messageId,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'PUBLISH_FAILED', message: err.message || 'Failed to publish order' });
  }
});

const applicationPermissions: Record<string, Permission> = {
  booster: Permission.BOOSTER_APPLICATION_REVIEW, pilot: Permission.PILOT_APPLICATION_REVIEW,
  advertiser: Permission.ADVERTISER_APPLICATION_REVIEW, exchanger: Permission.EXCHANGER_APPLICATION_REVIEW,
};
function applicationSummary(application: any) {
  // General application review does not expose identity document references or document bytes.
  const username = application.user?.username || application.userId || 'Unknown';
  const displayName = application.user?.displayName || username;
  const submittedAt = application.submittedAt instanceof Date
    ? application.submittedAt.toISOString()
    : String(application.submittedAt || new Date().toISOString());

  return {
    id: application.id,
    userId: application.userId,
    username,
    displayName,
    category: application.category,
    status: application.status,
    identityStatus: application.identityStatus,
    game: application.game,
    service: application.service,
    submittedAt,
    createdAt: submittedAt,
    reviewedAt: application.reviewedAt,
    reviewedBy: application.reviewedBy,
    reviewerNotes: application.reviewNotes,
    rejectionReason: application.rejectionReason,
    supplementalInfo: application.supplementalInfo,
    roleSyncStatus: application.roleSyncStatus,
  };
}

/**
 * GET /management/applications — Registration applications queue (booster, pilot, advertiser, exchanger)
 */
operationsRouter.get('/management/applications', requireAuth, requireLivePermission([
  Permission.BOOSTER_APPLICATION_REVIEW,
  Permission.PILOT_APPLICATION_REVIEW,
  Permission.ADVERTISER_APPLICATION_REVIEW,
  Permission.EXCHANGER_APPLICATION_REVIEW,
]), async (req: Request, res: Response): Promise<void> => {
  try {
    const actorId = (req as AuthenticatedRequest).user.discordId;
    const categories = [];
    for (const [category, permission] of Object.entries(applicationPermissions)) {
      if ((await authorize(actorId, permission)).allowed) categories.push(category);
    }
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    if (category && !categories.includes(category)) { res.status(403).json({ error: 'UNAUTHORIZED_REVIEWER' }); return; }
    const page = Number.isSafeInteger(Number(req.query.page)) ? Math.max(1, Number(req.query.page)) : 1;
    const limit = Number.isSafeInteger(Number(req.query.limit)) ? Math.min(50, Math.max(1, Number(req.query.limit))) : 15;
    const skip = (page - 1) * limit;
    const where: any = { category: category || { in: categories } };
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    if (status && status !== 'all') where.status = status;
    else if (!status) where.status = { in: ['pending', 'under_review', 'info_requested', 'awaiting_identity_verification'] };
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) where.OR = [{ userId: { contains: search } }, { user: { username: { contains: search } } }, { user: { displayName: { contains: search } } }];
    for (const [key, bound] of [['startDate', 'gte'], ['endDate', 'lte']] as const) {
      if (!req.query[key]) continue;
      const value = new Date(String(req.query[key]));
      if (isNaN(value.getTime())) { res.status(400).json({ error: 'INVALID_DATE' }); return; }
      value.setUTCHours(bound === 'gte' ? 0 : 23, bound === 'gte' ? 0 : 59, bound === 'gte' ? 0 : 59, bound === 'gte' ? 0 : 999);
      where.submittedAt = { ...where.submittedAt, [bound]: value };
    }

    const [total, applications] = await Promise.all([
      prisma.registrationApplication.count({ where }),
      prisma.registrationApplication.findMany({
        where,
        include: {
          user: {
            select: { discordId: true, username: true, displayName: true },
          },
          game: { select: { slug: true, displayName: true } },
          service: { select: { id: true, displayName: true } },
          reviewedBy: { select: { discordId: true, username: true, displayName: true } },
        },
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    res.json({
      success: true,
      page,
      limit,
      total,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      applications: applications.map(applicationSummary),
    });
  } catch (err: any) {
    console.error('[Operations] Management applications error:', err);
    res.status(500).json({ error: 'Failed to fetch registration applications' });
  }
});

operationsRouter.get('/management/applications/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) { res.status(400).json({ error: 'INVALID_APPLICATION_ID' }); return; }
  try {
    const application = await prisma.registrationApplication.findUnique({ where: { id }, include: {
      user: { select: { username: true, displayName: true } }, game: { select: { displayName: true } },
      service: { select: { displayName: true } }, reviewedBy: { select: { username: true } },
    } });
    if (!application) { res.status(404).json({ error: 'APPLICATION_NOT_FOUND' }); return; }
    const actorId = (req as AuthenticatedRequest).user.discordId;
    const permission = applicationPermissions[application.category];
    if (!permission || !(await authorize(actorId, permission)).allowed) { res.status(403).json({ error: 'UNAUTHORIZED_REVIEWER' }); return; }
    const history = await prisma.auditLog.findMany({ where: { entityType: 'RegistrationApplication', entityId: String(id) },
      select: { id: true, action: true, reason: true, newValues: true, createdAt: true, actor: { select: { username: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    let qualifications: Record<string, unknown> = {};
    try { const raw = JSON.parse(application.qualifications); if (raw && typeof raw === 'object' && !Array.isArray(raw)) qualifications = Object.fromEntries(Object.entries(raw).filter(([key]) => !/identity|passport|selfie|document|file|receipt/i.test(key))); } catch {}
    const actions = actorId === application.userId || ['approved', 'rejected', 'cancelled'].includes(application.status) ? [] : ['approve', 'reject', 'request_info'];
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, application: { ...applicationSummary(application), qualifications, actions }, history: history.map(({ newValues, ...event }) => { let notes: string | null = null; try { const values = JSON.parse(newValues || '{}'); notes = typeof values.reviewNotes === 'string' ? values.reviewNotes : typeof values.notes === 'string' ? values.notes : typeof values.reason === 'string' ? values.reason : null; } catch {} return { ...event, notes }; }) });
  } catch { res.status(500).json({ error: 'APPLICATION_DETAILS_FAILED' }); }
});

/**
 * POST /management/applications/:id/review — Review registration application with anti self-review and category permissions
 */
operationsRouter.post('/management/applications/:id/review', requireAuth, requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const applicationId = Number(req.params.id);
    if (isNaN(applicationId) || applicationId <= 0) {
      res.status(400).json({ error: 'INVALID_APPLICATION_ID', message: 'Valid application ID required' });
      return;
    }

    const existingApp = await prisma.registrationApplication.findUnique({ where: { id: applicationId } });
    if (!existingApp) {
      res.status(404).json({ error: 'APPLICATION_NOT_FOUND', message: `Application #${applicationId} not found` });
      return;
    }

    if (existingApp.userId === user.discordId) {
      res.status(403).json({ error: 'CANNOT_REVIEW_OWN_APPLICATION', message: 'Reviewers cannot review their own application' });
      return;
    }

    const { decision, reason, reviewerNotes } = req.body;
    if (!['approve', 'reject', 'request_info', 'start_identity_verification', 'verify_identity'].includes(decision)) {
      res.status(400).json({ error: 'INVALID_DECISION', message: 'Invalid review decision specified' });
      return;
    }

    // Dynamic Server-Authoritative Category Permission Enforcement
    let requiredPermission = Permission.BOOSTER_APPLICATION_REVIEW;
    if (existingApp.category === 'pilot') {
      requiredPermission = Permission.PILOT_APPLICATION_REVIEW;
    } else if (existingApp.category === 'advertiser') {
      requiredPermission = Permission.ADVERTISER_APPLICATION_REVIEW;
    } else if (existingApp.category === 'exchanger') {
      requiredPermission = Permission.EXCHANGER_APPLICATION_REVIEW;
    }

    if (decision === 'start_identity_verification' || decision === 'verify_identity') {
      requiredPermission = Permission.SENSITIVE_IDENTITY_REVIEW;
    }

    const auth = await authorize(user.discordId, requiredPermission);
    if (!auth.allowed) {
      res.status(403).json({
        error: 'UNAUTHORIZED_REVIEWER',
        message: `Insufficient permissions: '${requiredPermission}' required to evaluate ${existingApp.category} applications.`,
      });
      return;
    }

    const updated = await reviewApplication({
      reviewerId: user.discordId,
      applicationId,
      decision,
      reason,
      reviewNotes: reviewerNotes || (req.body as any).reviewNotes,
      discordClient: getGlobalDiscordClient(),
    });

    res.json({
      success: true,
      message: `Application #${applicationId} decision '${decision}' successfully applied.`,
      application: updated,
    });
  } catch (err: any) {
    const isForbidden = err.code === 'SELF_REVIEW_PROHIBITED' ||
      err.code === 'UNAUTHORIZED_REVIEWER' ||
      err.message?.includes('UNAUTHORIZED_REVIEWER') ||
      err.message?.includes('CANNOT_REVIEW_OWN_APPLICATION');
    const status = isForbidden ? 403 : 400;
    res.status(status).json({ error: err.code || 'REVIEW_FAILED', message: err.message || 'Application review failed' });
  }
});

/**
 * GET /management/disputes — Full disputes queue for management
 */
operationsRouter.get('/management/disputes', requireAuth, requireLivePermission(Permission.DISPUTE_REVIEW), async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const statusFilter = req.query.status ? String(req.query.status) : undefined;
    const allDisputes = await getDisputesForUser(user.discordId, true, { status: statusFilter });
    const total = allDisputes.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const skip = (page - 1) * limit;
    const paginatedDisputes = allDisputes.slice(skip, skip + limit);

    res.json({
      success: true,
      page,
      limit,
      total,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      disputes: paginatedDisputes,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch disputes' });
  }
});

/**
 * POST /management/disputes/:id/resolve — Management resolution of order dispute with anti self-approval
 */
operationsRouter.post('/management/disputes/:id/resolve', requireAuth, requireLivePermission(Permission.DISPUTE_RESOLVE), requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const disputeId = Number(req.params.id);
    if (isNaN(disputeId) || disputeId <= 0) {
      res.status(400).json({ error: 'INVALID_DISPUTE_ID', message: 'Valid dispute ID required' });
      return;
    }

    const existingDispute = await prisma.orderDispute.findUnique({ where: { id: disputeId } });
    if (!existingDispute) {
      res.status(404).json({ error: 'DISPUTE_NOT_FOUND', message: `Dispute #${disputeId} not found` });
      return;
    }

    if (existingDispute.openedById === user.discordId) {
      res.status(403).json({ error: 'CANNOT_RESOLVE_OWN_DISPUTE', message: 'Claimants cannot resolve their own opened dispute.' });
      return;
    }

    const rawDecision = req.body.decision;
    const notes = req.body.resolutionNotes || req.body.notes;
    let decision = rawDecision;
    if (['release_booster', 'refund_customer', 'split'].includes(rawDecision)) {
      decision = 'resolved';
    } else if (rawDecision === 'dismiss') {
      decision = 'rejected';
    }

    if (!['resolved', 'rejected', 'cancelled'].includes(decision)) {
      res.status(400).json({ error: 'INVALID_DECISION', message: "Decision must be 'resolved', 'rejected', or 'cancelled'" });
      return;
    }

    const result = await resolveOrderDispute({
      disputeId,
      resolverId: user.discordId,
      decision,
      resolutionNotes: notes,
      discordClient: getGlobalDiscordClient(),
    });

    res.json({
      success: true,
      message: `Dispute #${disputeId} concluded as '${decision}'.`,
      dispute: result,
    });
  } catch (err: any) {
    const status = err.code === 'SELF_RESOLUTION_PROHIBITED' ? 403 : err.name === 'DomainError' ? 400 : 500;
    res.status(status).json({ error: err.code || 'RESOLVE_FAILED', message: err.message || 'Dispute resolution failed' });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. KYC MANAGEMENT PORTAL ENDPOINTS (/api/management/kyc/*)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /management/kyc/applications — Secure list of KYC and pilot identity applications
 * Strictly guarded by Permission.SENSITIVE_IDENTITY_REVIEW (Owner, Admin, Management/manager only).
 */
operationsRouter.get('/management/kyc/applications', requireAuth, requireKycReviewerAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const status = req.query.status ? String(req.query.status) : undefined;
    const category = req.query.category ? String(req.query.category) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const skip = (page - 1) * limit;

    const where: any = {
      AND: [
        {
          OR: [
            { category: { in: ['pilot', 'exchanger', 'advertiser'] } },
            { identityStatus: { not: 'none' } },
          ],
        },
      ],
    };

    if (category) {
      where.AND.push({ category });
    }

    if (status && status !== 'all') {
      if (status === 'pending') {
        where.AND.push({ status: { in: ['pending', 'under_review', 'awaiting_identity_verification', 'info_requested'] } });
      } else {
        where.AND.push({ status });
      }
    }

    if (search) {
      const numericId = Number(search.replace(/^#/, ''));
      const searchOr: any[] = [
        { userId: { contains: search } },
        { user: { username: { contains: search } } },
        { user: { displayName: { contains: search } } },
      ];
      if (!isNaN(numericId) && Number.isInteger(numericId) && numericId > 0) {
        searchOr.push({ id: numericId });
      }
      where.AND.push({ OR: searchOr });
    }

    const [total, applications] = await Promise.all([
      prisma.registrationApplication.count({ where }),
      prisma.registrationApplication.findMany({
        where,
        include: {
          user: {
            select: { discordId: true, username: true, displayName: true, createdAt: true },
          },
          game: { select: { slug: true, displayName: true } },
          service: { select: { id: true, displayName: true } },
          reviewedBy: { select: { discordId: true, username: true, displayName: true } },
        },
        orderBy: { submittedAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    // Also fetch associated PilotVerification records to display verification status
    const userIds = applications.map((a) => a.userId);
    const pilotVerifications = await prisma.pilotVerification.findMany({
      where: { userId: { in: userIds } },
    });

    const kycItems = applications.map((app) => {
      const pVerif = pilotVerifications.find((pv) => pv.userId === app.userId && (!app.gameSlug || pv.gameSlug === app.gameSlug));
      
      let parsedQualifications: any = {};
      try {
        parsedQualifications = JSON.parse(app.qualifications || '{}');
      } catch {
        parsedQualifications = { raw: app.qualifications };
      }

      return {
        id: app.id,
        userId: app.userId,
        username: app.user.username,
        displayName: app.user.displayName,
        applicant: {
          discordId: app.user.discordId,
          username: app.user.username,
          displayName: app.user.displayName,
          joinedAt: app.user.createdAt,
        },
        category: app.category,
        gameSlug: app.gameSlug,
        gameDisplayName: app.game?.displayName || app.gameSlug || 'Universal',
        status: app.status,
        identityStatus: app.identityStatus,
        pilotVerificationStatus: pVerif?.status || 'none',
        verificationStatus: pVerif?.status || 'none',
        hasIdentityDoc: Boolean(pVerif?.identityDocumentRef || parsedQualifications?.identityDocumentRef),
        hasPassportDoc: Boolean(pVerif?.passportDocumentRef || parsedQualifications?.passportDocumentRef),
        hasSelfieDoc: Boolean(pVerif?.selfieDocumentRef || parsedQualifications?.selfieDocumentRef),
        submittedAt: app.submittedAt,
        createdAt: app.submittedAt,
        reviewedAt: app.reviewedAt,
        reviewedBy: app.reviewedBy ? { username: app.reviewedBy.username, displayName: app.reviewedBy.displayName } : null,
        rejectionReason: app.rejectionReason,
        reviewNotes: app.reviewNotes,
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;
    res.json({
      success: true,
      page,
      limit,
      total,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      applications: kycItems,
    });
  } catch (err: any) {
    console.error('[Operations] KYC applications list error:', err);
    res.status(500).json({ error: 'Failed to retrieve KYC applications' });
  }
});

/**
 * GET /management/kyc/applications/:id — Detailed KYC application data for reviewer
 */
operationsRouter.get('/management/kyc/applications/:id', requireAuth, requireKycReviewerAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const applicationId = Number(req.params.id);
    if (isNaN(applicationId) || applicationId <= 0) {
      res.status(400).json({ error: 'INVALID_ID', message: 'Valid application ID required' });
      return;
    }

    const application = await prisma.registrationApplication.findUnique({
      where: { id: applicationId },
      include: {
        user: {
          select: { discordId: true, username: true, displayName: true, phoneNumber: true, telegramUsername: true, whatsappNumber: true, createdAt: true },
        },
        game: true,
        service: true,
        reviewedBy: {
          select: { discordId: true, username: true, displayName: true },
        },
      },
    });

    if (!application) {
      res.status(404).json({ error: 'APPLICATION_NOT_FOUND', message: 'KYC application not found' });
      return;
    }

    // Fetch pilot verification record if applicable
    const pilotVerification = await prisma.pilotVerification.findFirst({
      where: {
        userId: application.userId,
        ...(application.gameSlug ? { gameSlug: application.gameSlug } : {}),
      },
    });

    // Fetch audit history for this application
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'RegistrationApplication',
        entityId: String(applicationId),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    let qualifications: any = {};
    try {
      qualifications = JSON.parse(application.qualifications || '{}');
    } catch {
      qualifications = { raw: application.qualifications };
    }

    // Mask actual filesystem paths; provide secure document keys
    const documents = {
      identityDoc: pilotVerification?.identityDocumentRef || qualifications?.identityDocumentRef || null,
      passportDoc: pilotVerification?.passportDocumentRef || qualifications?.passportDocumentRef || null,
      selfieDoc: pilotVerification?.selfieDocumentRef || qualifications?.selfieDocumentRef || null,
    };

    const mappedAuditLogs = auditLogs.map((l) => ({
      id: l.id,
      actorId: l.actorId,
      action: l.action,
      reason: l.reason,
      createdAt: l.createdAt,
    }));

    res.json({
      success: true,
      application: {
        id: application.id,
        userId: application.userId,
        username: application.user.username,
        displayName: application.user.displayName,
        phoneNumber: application.user.phoneNumber || qualifications?.phoneNumber || null,
        telegramUsername: application.user.telegramUsername || null,
        whatsappNumber: application.user.whatsappNumber || null,
        applicant: application.user,
        category: application.category,
        gameSlug: application.gameSlug,
        gameName: application.game?.displayName || application.gameSlug,
        serviceName: application.service?.displayName || null,
        preferredLanguage: application.preferredLanguage,
        status: application.status,
        identityStatus: application.identityStatus,
        pilotVerificationStatus: pilotVerification?.status || 'none',
        verificationStatus: pilotVerification?.status || 'none',
        qualifications,
        supplementalInfo: application.supplementalInfo,
        rejectionReason: application.rejectionReason,
        reviewNotes: application.reviewNotes,
        reviewNote: application.reviewNotes,
        submittedAt: application.submittedAt,
        createdAt: application.submittedAt,
        infoRequestedAt: application.infoRequestedAt,
        infoRespondedAt: application.infoRespondedAt,
        reviewedAt: application.reviewedAt,
        reviewedBy: application.reviewedBy,
        documents: {
          hasIdentityDoc: Boolean(documents.identityDoc),
          hasPassportDoc: Boolean(documents.passportDoc),
          hasSelfieDoc: Boolean(documents.selfieDoc),
          identityDocKey: documents.identityDoc ? path.basename(documents.identityDoc) : null,
          passportDocKey: documents.passportDoc ? path.basename(documents.passportDoc) : null,
          selfieDocKey: documents.selfieDoc ? path.basename(documents.selfieDoc) : null,
          identityDocumentRef: documents.identityDoc,
          passportDocumentRef: documents.passportDoc,
          selfieDocumentRef: documents.selfieDoc,
        },
      },
      documents: {
        hasIdentityDoc: Boolean(documents.identityDoc),
        hasPassportDoc: Boolean(documents.passportDoc),
        hasSelfieDoc: Boolean(documents.selfieDoc),
        identityDocumentRef: documents.identityDoc,
        passportDocumentRef: documents.passportDoc,
        selfieDocumentRef: documents.selfieDoc,
        identityDocKey: documents.identityDoc ? path.basename(documents.identityDoc) : null,
        passportDocKey: documents.passportDoc ? path.basename(documents.passportDoc) : null,
        selfieDocKey: documents.selfieDoc ? path.basename(documents.selfieDoc) : null,
      },
      auditHistory: mappedAuditLogs,
      auditTrail: mappedAuditLogs,
    });
  } catch (err: any) {
    console.error('[Operations] KYC application detail error:', err);
    res.status(500).json({ error: 'Failed to fetch KYC application details' });
  }
});

/**
 * POST /management/kyc/applications/:id/decision — Execute authoritative KYC decision
 * Decisions:
 *  - verify_identity: Approves identity status and marks PilotVerification as approved.
 *  - start_identity_verification: Moves application to awaiting_identity_verification.
 *  - request_info: Asks applicant for more details.
 *  - reject: Rejects identity verification with mandatory reason.
 */
operationsRouter.post('/management/kyc/applications/:id/decision', requireAuth, requireKycReviewerAccess, requireCsrf, async (req: Request, res: Response): Promise<void> => {
  try {
    const { user } = req as AuthenticatedRequest;
    const applicationId = Number(req.params.id);
    if (isNaN(applicationId) || applicationId <= 0) {
      res.status(400).json({ error: 'INVALID_APPLICATION_ID', message: 'Valid application ID required' });
      return;
    }

    const { decision, reason, reviewNotes } = req.body;
    const validDecisions = ['verify_identity', 'start_identity_verification', 'request_info', 'reject', 'approve'];
    if (!validDecisions.includes(decision)) {
      res.status(400).json({ error: 'INVALID_DECISION', message: `Decision must be one of: ${validDecisions.join(', ')}` });
      return;
    }

    if (decision === 'reject' && (!reason || reason.trim().length < 5)) {
      res.status(400).json({ error: 'REASON_REQUIRED', message: 'A rejection reason with at least 5 characters is mandatory.' });
      return;
    }

    const application = await prisma.registrationApplication.findUnique({
      where: { id: applicationId },
    });

    if (!application) {
      res.status(404).json({ error: 'APPLICATION_NOT_FOUND', message: 'Application does not exist' });
      return;
    }

    // Strict Anti Self-Review Protection
    if (application.userId === user.discordId) {
      res.status(403).json({ error: 'SELF_REVIEW_PROHIBITED', message: 'Reviewers cannot evaluate or approve their own KYC application.' });
      return;
    }

    const updated = await reviewApplication({
      reviewerId: user.discordId,
      applicationId,
      decision,
      reason: reason?.trim() || undefined,
      reviewNotes: reviewNotes?.trim() || undefined,
      discordClient: getGlobalDiscordClient(),
    });

    res.json({
      success: true,
      message: `KYC application #${applicationId} decision '${decision}' successfully executed.`,
      application: updated,
    });
  } catch (err: any) {
    console.error('[Operations] KYC decision error:', err);
    res.status(400).json({ error: 'KYC_DECISION_FAILED', message: err.message || 'KYC decision processing failed' });
  }
});

/**
 * Shared helper to authoritatively serve a KYC document:
 *  - Enforces SENSITIVE_IDENTITY_REVIEW permission
 *  - Resolves target application and checks eligibility
 *  - Validates document is registered in DB for this application
 *  - Derives filename strictly from trusted database metadata
 *  - Verifies realpath containment and rejects symlinks
 *  - Sets no-cache, no-store, nosniff and security headers
 *  - Never exposes filesystem paths or sensitive error details
 */
async function serveSecureKycDocument(
  res: Response,
  applicationId: number,
  docTypeOrRef: string,
  byDocType: boolean
): Promise<void> {
  if (isNaN(applicationId) || applicationId <= 0) {
    res.status(400).json({ error: 'INVALID_APPLICATION_ID', message: 'Valid application ID required' });
    return;
  }

  const application = await prisma.registrationApplication.findUnique({
    where: { id: applicationId },
  });
  if (!application) {
    res.status(404).json({ error: 'APPLICATION_NOT_FOUND', message: 'Application not found' });
    return;
  }

  const isEligible = ['pilot', 'exchanger'].includes(application.category) || (application.identityStatus && application.identityStatus !== 'none');
  if (!isEligible) {
    res.status(400).json({ error: 'INELIGIBLE_FOR_KYC', message: 'Application is not eligible for KYC document review' });
    return;
  }

  const pilotVerif = await prisma.pilotVerification.findFirst({
    where: {
      userId: application.userId,
      ...(application.gameSlug ? { gameSlug: application.gameSlug } : {}),
    },
  });

  let qualDocs: any = {};
  try {
    qualDocs = JSON.parse(application.qualifications || '{}');
  } catch {}

  const registeredDocs: Record<string, string | null> = {
    identity: pilotVerif?.identityDocumentRef || qualDocs?.identityDocumentRef || null,
    identitydoc: pilotVerif?.identityDocumentRef || qualDocs?.identityDocumentRef || null,
    passport: pilotVerif?.passportDocumentRef || qualDocs?.passportDocumentRef || null,
    passportdoc: pilotVerif?.passportDocumentRef || qualDocs?.passportDocumentRef || null,
    selfie: pilotVerif?.selfieDocumentRef || qualDocs?.selfieDocumentRef || null,
    selfiedoc: pilotVerif?.selfieDocumentRef || qualDocs?.selfieDocumentRef || null,
  };

  let trustedDocRef: string | null = null;
  if (byDocType) {
    const normalizedType = docTypeOrRef.toLowerCase().trim();
    trustedDocRef = registeredDocs[normalizedType] || null;
    if (!trustedDocRef) {
      res.status(404).json({ error: 'DOCUMENT_NOT_FOUND', message: 'Requested document type not registered for this application' });
      return;
    }
  } else {
    // Matching by docRef: Must belong to this application's registered documents
    const requestedBase = path.basename(docTypeOrRef);
    const matchesAny = Object.values(registeredDocs).some(
      (ref) => ref && path.basename(ref) === requestedBase
    );
    if (!matchesAny) {
      res.status(403).json({ error: 'DOCUMENT_NOT_ASSOCIATED', message: 'Document does not belong to the authorized application' });
      return;
    }
    trustedDocRef = requestedBase;
  }

  const valResult = validateKycDocumentReference(trustedDocRef, KYC_DOCS_DIR);
  if (!valResult.valid) {
    if (valResult.error === 'PATH_TRAVERSAL_DETECTED') {
      res.status(400).json({ error: 'PATH_TRAVERSAL_DETECTED', message: 'Invalid document reference format' });
      return;
    }
    if (valResult.error === 'DISALLOWED_DOC_TYPE') {
      res.status(400).json({ error: 'DISALLOWED_DOC_TYPE', message: 'Disallowed document format or extension' });
      return;
    }
    if (valResult.error === 'ILLEGAL_LINK_DETECTED') {
      res.status(403).json({ error: 'ILLEGAL_LINK_DETECTED', message: 'Symbolic links are strictly prohibited' });
      return;
    }
    res.status(404).json({ error: 'DOCUMENT_NOT_FOUND', message: 'Document file not found on secure storage' });
    return;
  }

  const baseName = valResult.baseName!;
  const canonicalPath = valResult.canonicalPath!;

  const ext = path.extname(baseName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
  };

  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.sendFile(canonicalPath);
}

/**
 * GET /management/kyc/applications/:id/documents/:docType — Application-scoped secure document file access
 * Enforces SENSITIVE_IDENTITY_REVIEW, application ownership, and realpath containment.
 */
operationsRouter.get('/management/kyc/applications/:id/documents/:docType', requireAuth, requireKycReviewerAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const applicationId = Number(req.params.id);
    const docType = req.params.docType;
    await serveSecureKycDocument(res, applicationId, docType, true);
  } catch (err: any) {
    res.status(500).json({ error: 'DOC_RETRIEVAL_FAILED', message: 'Failed to retrieve document' });
  }
});

/**
 * GET /management/kyc/documents/:docRef — Direct document file access with application binding
 * Validates docRef format, requires applicationId query, verifies ownership and containment.
 */
operationsRouter.get('/management/kyc/documents/:docRef', requireAuth, requireKycReviewerAccess, async (req: Request, res: Response): Promise<void> => {
  try {
    const rawRef = req.params.docRef;
    if (!rawRef || typeof rawRef !== 'string') {
      res.status(400).json({ error: 'INVALID_DOC_REF', message: 'Document reference required' });
      return;
    }

    if (rawRef.includes('..') || rawRef.includes('/') || rawRef.includes('\\') || path.basename(rawRef) !== rawRef) {
      res.status(400).json({ error: 'PATH_TRAVERSAL_DETECTED', message: 'Invalid document reference format' });
      return;
    }

    const applicationId = Number(req.query.applicationId);
    if (!applicationId || isNaN(applicationId) || applicationId <= 0) {
      res.status(400).json({ error: 'APPLICATION_ID_REQUIRED', message: 'Application ID is required to verify document ownership' });
      return;
    }

    await serveSecureKycDocument(res, applicationId, rawRef, false);
  } catch (err: any) {
    res.status(500).json({ error: 'DOC_RETRIEVAL_FAILED', message: 'Failed to retrieve document' });
  }
});

operationsRouter.get('/management/channel-mappings', requireAuth, requireManagementAccess, async (_req: Request, res: Response) => {
  try { res.json({ success: true, mappings: await listChannelMappings() }); } catch { res.status(500).json({ error: 'MAPPINGS_UNAVAILABLE' }); }
});
for (const method of ['post', 'put', 'delete'] as const) {
  operationsRouter[method]('/management/channel-mappings/:key', requireAuth, requireLivePermission(Permission.SERVICE_CONFIG_MANAGE), requireCsrf, async (req: Request, res: Response) => {
    try { res.json(await configureChannelMapping((req as AuthenticatedRequest).user.discordId, req.params.key, req.body, method === 'post' ? 'create' : method === 'put' ? 'update' : 'remove')); }
    catch (error: any) { res.status(400).json({ error: error.message }); }
  });
}
operationsRouter.post('/management/channel-mappings/:key/verify', requireAuth, requireLivePermission(Permission.SERVICE_CONFIG_MANAGE), requireCsrf, async (req: Request, res: Response) => {
  try { res.json(await inspectMappingConnectivity(req.params.key)); } catch (error: any) { res.status(400).json({ error: error.message }); }
});
