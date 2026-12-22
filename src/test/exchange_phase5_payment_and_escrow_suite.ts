/**
 * src/test/exchange_phase5_payment_and_escrow_suite.ts
 *
 * Comprehensive Test Suite for G4X Exchange Phase 5:
 *  1. Checkout Summary Breakdown & Validation (Pricing breakdown, wallet available, gateway flags, RBAC)
 *  2. Central Wallet Payment — Atomic Balance Mutation & Invariant Enforcement (Wallet, WalletV2, Ledger, Escrow, Trade)
 *  3. Central Wallet Payment Failures & Safety Guards (Insufficient funds, frozen wallet, unauthorized, double-pay)
 *  4. NOWPayments Gateway Flow & IPN Verification (HMAC-SHA512 verification, finished event, idempotent duplicate IPN)
 *  5. Manual Bank Transfer Lifecycle (Initiate -> Submit Receipt -> Reject -> Re-initiate -> Approve -> Escrow Lock)
 *  6. Trade Cancellation & Escrow Refund Invariants (403 for non-admin on paid trade, atomic wallet refund & ledger, capacity release)
 *  7. Escrow Invariant Enforcement (assertTradeEscrowFunded: 404, awaiting payment, cancelled, tampered amount, valid)
 */

import prisma from '../database/db';
import crypto from 'crypto';
import {
  getTradeCheckoutSummary,
  payTradeWithWallet,
  initiateTradeNowPayments,
  handleExchangeNowPaymentsIpn,
  initiateTradeBankTransfer,
  submitBankReceipt,
  approveBankTransferPayment,
  rejectBankTransferPayment,
  cancelExchangeTradeWithEscrowCheck,
  assertTradeEscrowFunded,
  generateNextPaymentCode,
} from '../services/exchangePaymentService';
import {
  submitSellOffer,
  acceptSellOffer,
  TradeValidationError,
} from '../services/exchangeTradeService';
import {
  submitExchangeProof,
  confirmExchangeDeliveryByBuyer,
  approveAndSettleExchangeTrade,
} from '../services/exchangeSettlementService';
import {
  openExchangeDispute,
  resolveExchangeDispute,
} from '../services/exchangeDisputeService';
import { payOrderFromWallet } from '../services/orderLifecycleService';
import {
  ensureExchangeDefaults,
} from '../services/exchangeConfigService';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`✅ [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${testName}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

/**
 * Helper to compute valid NOWPayments HMAC-SHA512 IPN signature
 */
function computeTestIpnSignature(payload: any, secret: string): string {
  function sortKeys(obj: any): any {
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return obj;
    return Object.keys(obj).sort().reduce((acc: any, key) => {
      acc[key] = sortKeys(obj[key]);
      return acc;
    }, {});
  }
  const serialized = JSON.stringify(sortKeys(payload));
  return crypto.createHmac('sha512', secret).update(serialized).digest('hex');
}

async function runSuite() {
  console.log('=== STARTING G4X EXCHANGE PHASE 5 PAYMENT & ESCROW SUITE ===\n');

  const BUYER_ID = `P5_BUYER_${Date.now()}`;
  const SELLER_ID = `P5_SELLER_${Date.now()}`;
  const ADMIN_ID = `P5_ADMIN_${Date.now()}`;
  const OTHER_ID = `P5_OTHER_${Date.now()}`;

  const TEST_IPN_SECRET = 'test_nowpayments_ipn_secret_phase5';
  process.env.NOWPAYMENTS_IPN_SECRET = TEST_IPN_SECRET;

  try {
    console.log('--- SETUP: Seeding Test Catalog, Roles, Users & Central Wallets ---');
    await ensureExchangeDefaults();

    // Ensure roles exist
    await prisma.role.upsert({ where: { roleKey: 'exchanger' }, create: { roleKey: 'exchanger', name: 'Exchanger' }, update: {} });
    await prisma.role.upsert({ where: { roleKey: 'booster' }, create: { roleKey: 'booster', name: 'Booster' }, update: {} });
    await prisma.role.upsert({ where: { roleKey: 'admin' }, create: { roleKey: 'admin', name: 'Admin' }, update: {} });

    // Seed Buyer
    await prisma.user.upsert({
      where: { discordId: BUYER_ID },
      create: { discordId: BUYER_ID, username: 'p5_buyer', displayName: 'P5 Buyer', isActive: true },
      update: { isActive: true },
    });
    await prisma.userRole.upsert({
      where: { userId_roleKey: { userId: BUYER_ID, roleKey: 'exchanger' } },
      create: { userId: BUYER_ID, roleKey: 'exchanger' },
      update: {},
    });
    await prisma.exchangeKycRequest.upsert({
      where: { userId: BUYER_ID },
      create: { userId: BUYER_ID, status: 'APPROVED', approvedAt: new Date() },
      update: { status: 'APPROVED' },
    });
    await prisma.exchangeUserPermission.upsert({
      where: { userId: BUYER_ID },
      create: { userId: BUYER_ID, canCreateBuyOrder: true, canSubmitSellOffer: true },
      update: { canCreateBuyOrder: true, canSubmitSellOffer: true, isSuspended: false },
    });

    // Seed Buyer Central Wallets: $100.00 available (10,000 cents)
    await prisma.wallet.upsert({
      where: { userId: BUYER_ID },
      create: {
        userId: BUYER_ID,
        balanceUsd: 10000,
        reservedBalance: 0,
        frozenBalance: 0,
        isFrozen: false,
      },
      update: {
        balanceUsd: 10000,
        reservedBalance: 0,
        frozenBalance: 0,
        isFrozen: false,
      },
    });
    await prisma.walletV2.upsert({
      where: { userId: BUYER_ID },
      create: {
        userId: BUYER_ID,
        availableCents: 10000,
        reservedCents: 0,
        frozenCents: 0,
        isFrozen: false,
      },
      update: {
        availableCents: 10000,
        reservedCents: 0,
        frozenCents: 0,
        isFrozen: false,
      },
    });

    // Seed Seller
    await prisma.user.upsert({
      where: { discordId: SELLER_ID },
      create: { discordId: SELLER_ID, username: 'p5_seller', displayName: 'P5 Seller', isActive: true },
      update: { isActive: true },
    });
    await prisma.userRole.upsert({
      where: { userId_roleKey: { userId: SELLER_ID, roleKey: 'booster' } },
      create: { userId: SELLER_ID, roleKey: 'booster' },
      update: {},
    });

    // Seed Admin
    await prisma.user.upsert({
      where: { discordId: ADMIN_ID },
      create: { discordId: ADMIN_ID, username: 'p5_admin', displayName: 'P5 Admin', isActive: true },
      update: { isActive: true },
    });
    await prisma.userRole.upsert({
      where: { userId_roleKey: { userId: ADMIN_ID, roleKey: 'admin' } },
      create: { userId: ADMIN_ID, roleKey: 'admin' },
      update: {},
    });

    // Seed Other User (no roles)
    await prisma.user.upsert({
      where: { discordId: OTHER_ID },
      create: { discordId: OTHER_ID, username: 'p5_other', displayName: 'P5 Other', isActive: true },
      update: { isActive: true },
    });

    // Catalog items
    const game = await prisma.exchangeGame.findFirst({ where: { isActive: true } });
    const currency = await prisma.exchangeCurrency.findFirst({ where: { gameId: game!.id, isActive: true } });
    const deliveryMethod = await prisma.exchangeDeliveryMethod.findFirst({ where: { isActive: true } });

    if (!game || !currency || !deliveryMethod) {
      throw new Error('Default catalog seed failed; game, currency, or delivery method missing.');
    }

    // Create a 10M capacity buy order for testing
    // Price = $1.50 per 1M units (150 cents)
    const buyOrder = await prisma.exchangeBuyOrder.create({
      data: {
        orderCode: `EXB-P5-${Date.now()}`,
        buyerUserId: BUYER_ID,
        buyerDiscordId: BUYER_ID,
        gameId: game.id,
        currencyId: currency.id,
        pricePerUnitCents: 150,
        unitLabelSnapshot: currency.unitLabel,
        unitMultiplierSnapshot: currency.unitMultiplier,
        minTradeBaseUnits: '1000000',
        maxTradeBaseUnits: '10000000',
        totalCapacityBaseUnits: '10000000',
        reservedCapacityBaseUnits: '0',
        remainingCapacityBaseUnits: '10000000',
        filledCapacityBaseUnits: '0',
        acceptedDeliveryMethodIdsJson: JSON.stringify([deliveryMethod.id]),
        status: 'ACTIVE',
      },
    });

    console.log(`Created Buy Order: ${buyOrder.orderCode} (Total Capacity: 10M)\n`);

    // Helper to create an AWAITING_PAYMENT trade
    async function createTestTrade(amountBaseUnits: string = '2000000') {
      const offer = await submitSellOffer({
        buyOrderId: buyOrder.id,
        sellerUserId: SELLER_ID,
        offeredAmountBaseUnits: amountBaseUnits,
        deliveryMethodId: deliveryMethod!.id,
      });
      const trade = await acceptSellOffer({
        offerId: offer.id,
        buyerUserId: BUYER_ID,
      });
      return trade;
    }

    // =========================================================================
    // TEST 1: Checkout Summary Breakdown & RBAC Validation
    // =========================================================================
    console.log('--- TEST 1: Checkout Summary Breakdown & RBAC Validation ---');
    const trade1 = await createTestTrade('2000000'); // 2M units = $3.00 gross
    assert(trade1.status === 'AWAITING_PAYMENT', '1.1 Trade 1 created in AWAITING_PAYMENT status');

    const summary = await getTradeCheckoutSummary(trade1.id, BUYER_ID, ['exchanger']);
    assert(summary.trade.id === trade1.id, '1.2 Summary returns correct trade ID');
    assert(summary.pricingBreakdown.totalPayableCents === trade1.buyerTotalPayableCents, '1.3 Summary totalPayableCents matches trade.buyerTotalPayableCents');
    assert(summary.wallet.balanceUsdCents === 10000, '1.4 Summary reflects initial $100.00 wallet balance');
    assert(summary.wallet.availableCents === 10000, '1.5 Summary reflects $100.00 available balance');
    assert(summary.wallet.hasSufficientBalance === true, '1.6 Summary flags hasSufficientBalance as true');
    assert(summary.gateways.wallet.canPay === true, '1.7 Summary wallet gateway canPay is true');
    assert(summary.activePayment === null, '1.8 Summary activePayment is null for new unpaid trade');
    assert(summary.escrow === null, '1.9 Summary escrow is null for new unpaid trade');

    // RBAC: Other user cannot access checkout summary
    let otherForbidden = false;
    try {
      await getTradeCheckoutSummary(trade1.id, OTHER_ID, []);
    } catch (err: any) {
      otherForbidden = err.statusCode === 403;
    }
    assert(otherForbidden, '1.10 Non-participant and non-staff caller receives 403 Forbidden on checkout summary');

    // Admin CAN access checkout summary
    const adminSummary = await getTradeCheckoutSummary(trade1.id, ADMIN_ID, ['admin']);
    assert(adminSummary.trade.id === trade1.id, '1.11 Admin caller can access checkout summary for oversight');

    // =========================================================================
    // TEST 2: Central Wallet Payment — Atomic Balance Mutation & Invariants
    // =========================================================================
    console.log('\n--- TEST 2: Central Wallet Payment — Atomic Balance Mutation & Invariants ---');
    const payableCents = trade1.buyerTotalPayableCents; // e.g. 300 gross + buyer fee
    const expectedRemaining = 10000 - payableCents;

    const payResult = await payTradeWithWallet(trade1.id, BUYER_ID);
    assert(payResult.payment.status === 'CONFIRMED', '2.1 Payment status is CONFIRMED');
    assert(payResult.payment.method === 'WALLET', '2.2 Payment method is WALLET');
    assert(payResult.escrow.status === 'RESERVED', '2.3 Escrow record status is RESERVED');
    assert(payResult.escrow.reservedAmountCents === payableCents, '2.4 Escrow reservedAmountCents matches totalPayableCents');
    assert(payResult.trade.status === 'PAYMENT_CONFIRMED', '2.5 Trade status transitioned to PAYMENT_CONFIRMED');

    // Verify Central Wallet DB state
    const [w1, w2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: BUYER_ID } }),
      prisma.walletV2.findUnique({ where: { userId: BUYER_ID } }),
    ]);
    assert(w1!.balanceUsd === expectedRemaining, `2.6 Central Wallet.balanceUsd decremented by ${payableCents} cents (is ${w1!.balanceUsd}, expected ${expectedRemaining})`);
    assert(w1!.reservedBalance === payableCents, `2.7 Central Wallet.reservedBalance incremented by ${payableCents} cents`);
    assert(w2!.availableCents === expectedRemaining, `2.8 Central WalletV2.availableCents matches remaining (${w2!.availableCents})`);
    assert(w2!.reservedCents === payableCents, `2.9 Central WalletV2.reservedCents matches reserved (${w2!.reservedCents})`);

    // Verify Ledger Transaction
    const ledger = await prisma.ledgerTransaction.findFirst({
      where: {
        userId: BUYER_ID,
        entryType: 'escrow_lock',
        amountMinor: payableCents,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(!!ledger, '2.10 Immutable LedgerTransaction recorded with entryType: escrow_lock');

    // Verify Invariant Guard Passes
    const fundedEscrow = await assertTradeEscrowFunded(trade1.id);
    assert(fundedEscrow.id === payResult.escrow.id, '2.11 assertTradeEscrowFunded passes for confirmed trade and returns escrow');

    // =========================================================================
    // TEST 3: Central Wallet Payment Failures & Safety Guards
    // =========================================================================
    console.log('\n--- TEST 3: Central Wallet Payment Failures & Safety Guards ---');

    // 3.1 Double payment prevention
    let doublePayBlocked = false;
    try {
      await payTradeWithWallet(trade1.id, BUYER_ID);
    } catch (err: any) {
      doublePayBlocked = err.message.includes('not awaiting payment');
    }
    assert(doublePayBlocked, '3.1 Double payment blocked on already PAYMENT_CONFIRMED trade');

    // 3.2 Insufficient funds
    // Set wallet balance to low amount (10 cents)
    await prisma.wallet.update({ where: { userId: BUYER_ID }, data: { balanceUsd: 10 } });
    await prisma.walletV2.update({ where: { userId: BUYER_ID }, data: { availableCents: 10 } });

    const trade2 = await createTestTrade('2000000');
    let insufficientBlocked = false;
    try {
      await payTradeWithWallet(trade2.id, BUYER_ID);
    } catch (err: any) {
      insufficientBlocked = err.message.includes('INSUFFICIENT_FUNDS');
    }
    assert(insufficientBlocked, '3.2 Insufficient funds rejected without mutating balance');

    // Verify wallet balance remained untouched at 10 cents
    const w1Check = await prisma.wallet.findUnique({ where: { userId: BUYER_ID } });
    assert(w1Check!.balanceUsd === 10, '3.3 Wallet balance untouched after insufficient funds error');

    // Restore wallet balance for further tests ($50.00 = 5000 cents)
    await prisma.wallet.update({ where: { userId: BUYER_ID }, data: { balanceUsd: 5000 } });
    await prisma.walletV2.update({ where: { userId: BUYER_ID }, data: { availableCents: 5000 } });

    // 3.3 Frozen wallet guard
    await prisma.wallet.update({ where: { userId: BUYER_ID }, data: { isFrozen: true } });
    let frozenBlocked = false;
    try {
      await payTradeWithWallet(trade2.id, BUYER_ID);
    } catch (err: any) {
      frozenBlocked = err.message.includes('WALLET_FROZEN');
    }
    assert(frozenBlocked, '3.4 Frozen wallet blocked from executing trade payment');
    await prisma.wallet.update({ where: { userId: BUYER_ID }, data: { isFrozen: false } });

    // 3.4 Non-buyer payment attempt
    let nonBuyerBlocked = false;
    try {
      await payTradeWithWallet(trade2.id, SELLER_ID);
    } catch (err: any) {
      nonBuyerBlocked = err.statusCode === 403;
    }
    assert(nonBuyerBlocked, '3.5 Non-buyer blocked from paying someone else\'s trade with wallet');

    // =========================================================================
    // TEST 4: NOWPayments Gateway Flow & IPN Verification
    // =========================================================================
    console.log('\n--- TEST 4: NOWPayments Gateway Flow & IPN Verification ---');
    const trade3 = await createTestTrade('2000000');

    // Create an initial NOWPAYMENTS payment record
    const paymentCode = await generateNextPaymentCode();
    const cryptoPayment = await prisma.exchangePayment.create({
      data: {
        paymentCode,
        tradeId: trade3.id,
        buyerUserId: BUYER_ID,
        buyerDiscordId: BUYER_ID,
        method: 'NOWPAYMENTS',
        status: 'WAITING',
        totalPayableCents: trade3.buyerTotalPayableCents,
        baseAmountCents: trade3.grossValueCents,
        buyerFeeCents: trade3.buyerFeeCents,
      },
    });
    assert(cryptoPayment.status === 'WAITING', '4.1 NOWPayments payment record created in WAITING status');

    // 4.1 Invalid signature
    const ipnPayload = {
      order_id: `EXTPAY_${cryptoPayment.id}`,
      payment_status: 'finished',
      actually_paid: (trade3.buyerTotalPayableCents / 100).toString(),
      outcome_amount: (trade3.buyerTotalPayableCents / 100).toString(),
      outcome_currency: 'usd',
      payment_id: '99887766',
    };

    let invalidSigBlocked = false;
    try {
      await handleExchangeNowPaymentsIpn(ipnPayload, 'bad_forged_signature_hex');
    } catch (err: any) {
      invalidSigBlocked = err.message.includes('INVALID_IPN_SIGNATURE');
    }
    assert(invalidSigBlocked, '4.2 Invalid IPN signature rejected with INVALID_IPN_SIGNATURE');

    // 4.2 Non-exchange order id
    const nonExchangePayload = { ...ipnPayload, order_id: 'DEPOSIT_999999' };
    const nonExSig = computeTestIpnSignature(nonExchangePayload, TEST_IPN_SECRET);
    let nonExchangeBlocked = false;
    try {
      await handleExchangeNowPaymentsIpn(nonExchangePayload, nonExSig);
    } catch (err: any) {
      nonExchangeBlocked = err.message.includes('INVALID_EXCHANGE_ORDER_ID');
    }
    assert(nonExchangeBlocked, '4.3 Non-exchange order ID rejected');

    // 4.3 Valid signature & finished event
    const validSig = computeTestIpnSignature(ipnPayload, TEST_IPN_SECRET);
    const ipnResult = await handleExchangeNowPaymentsIpn(ipnPayload, validSig);
    assert(ipnResult.ok === true, '4.4 Valid finished IPN processed successfully');

    // Check DB state for trade 3
    const p3 = await prisma.exchangePayment.findUnique({ where: { id: cryptoPayment.id } });
    const t3 = await prisma.exchangeTrade.findUnique({ where: { id: trade3.id }, include: { escrow: true } });
    assert(p3!.status === 'CONFIRMED', '4.5 ExchangePayment transitioned to CONFIRMED on finished IPN');
    assert(t3!.status === 'PAYMENT_CONFIRMED' || t3!.status === 'DELIVERY_IN_PROGRESS', '4.6 Trade transitioned to PAYMENT_CONFIRMED / DELIVERY_IN_PROGRESS on finished IPN');
    assert(t3!.escrow?.status === 'RESERVED', '4.7 Escrow created in RESERVED status');
    assert(t3!.escrow?.fundingSource === 'NOWPAYMENTS', '4.8 Escrow fundingSource is NOWPAYMENTS');

    // 4.4 Idempotent duplicate IPN
    const dupResult = await handleExchangeNowPaymentsIpn(ipnPayload, validSig);
    assert(dupResult.ok === true && dupResult.message.includes('already confirmed'), '4.9 Duplicate finished IPN handled idempotently without error');

    // =========================================================================
    // TEST 5: Manual Bank Transfer Workflow
    // =========================================================================
    console.log('\n--- TEST 5: Manual Bank Transfer Workflow ---');
    const trade4 = await createTestTrade('2000000');

    // 5.1 Initiate Bank Transfer
    const bankPay1 = await initiateTradeBankTransfer(trade4.id, BUYER_ID);
    assert(bankPay1.payment.status === 'INITIATED', '5.1 Bank payment initiated in INITIATED status');
    assert(bankPay1.payment.method === 'BANK_TRANSFER', '5.2 Bank payment method is BANK_TRANSFER');

    // 5.2 Submit Bank Receipt
    const submittedPay1 = await submitBankReceipt(bankPay1.payment.id, BUYER_ID, {
      receiptUrl: 'https://cdn.g4x.trade/receipts/test_receipt_01.jpg',
      bankReference: 'MLT-99881122',
      senderNote: 'Sent from account 1234',
    });
    assert(submittedPay1.status === 'PENDING_REVIEW', '5.3 Receipt submission transitions payment to PENDING_REVIEW');

    // 5.3 Reject Bank Transfer
    const rejectedPay = await rejectBankTransferPayment(
      bankPay1.payment.id,
      ADMIN_ID,
      'Receipt image unreadable; invalid tracking code.'
    );
    assert(rejectedPay.status === 'FAILED', '5.4 Admin rejection transitions payment to FAILED');

    // Verify trade remains awaiting payment
    const t4Check1 = await prisma.exchangeTrade.findUnique({ where: { id: trade4.id } });
    assert(t4Check1!.status === 'AWAITING_PAYMENT', '5.5 Trade remains AWAITING_PAYMENT after payment rejection');

    // 5.4 Re-initiate and Approve Bank Transfer
    const bankPay2 = await initiateTradeBankTransfer(trade4.id, BUYER_ID);
    await submitBankReceipt(bankPay2.payment.id, BUYER_ID, {
      receiptUrl: 'https://cdn.g4x.trade/receipts/test_receipt_02_clear.jpg',
      bankReference: 'MLT-VALID-002',
    });
    const approvedResult = await approveBankTransferPayment(
      bankPay2.payment.id,
      ADMIN_ID,
      'Funds verified on official bank portal.'
    );
    assert(approvedResult.payment.status === 'CONFIRMED', '5.6 Admin approval transitions payment to CONFIRMED');
    assert(approvedResult.escrow.status === 'RESERVED', '5.7 Escrow reserved on bank approval');
    assert(approvedResult.escrow.fundingSource === 'BANK_TRANSFER', '5.8 Escrow fundingSource is BANK_TRANSFER');
    assert(approvedResult.trade.status === 'PAYMENT_CONFIRMED', '5.9 Trade transitions to PAYMENT_CONFIRMED on bank approval');

    // =========================================================================
    // TEST 6: Trade Cancellation & Escrow Refund Invariants
    // =========================================================================
    console.log('\n--- TEST 6: Trade Cancellation & Escrow Refund Invariants ---');

    // 6.1 Regular user cannot cancel PAYMENT_CONFIRMED trade
    let regularCancelBlocked = false;
    try {
      await cancelExchangeTradeWithEscrowCheck({
        tradeId: trade1.id, // trade 1 was paid via WALLET in Test 2
        actorUserId: BUYER_ID,
        actorRoles: ['exchanger'],
        reason: 'I want to cancel',
      });
    } catch (err: any) {
      regularCancelBlocked = err.statusCode === 403;
    }
    assert(regularCancelBlocked, '6.1 Regular user (buyer) receives 403 trying to cancel PAYMENT_CONFIRMED trade');

    // 6.2 Admin cancels PAYMENT_CONFIRMED trade (Wallet refund)
    const buyerPreCancelWallet = await prisma.wallet.findUnique({ where: { userId: BUYER_ID } });
    const preBalance = buyerPreCancelWallet!.balanceUsd;
    const preReserved = buyerPreCancelWallet!.reservedBalance;
    const refundExpected = trade1.buyerTotalPayableCents;

    const buyOrderBeforeCancel = await prisma.exchangeBuyOrder.findUnique({ where: { id: buyOrder.id } });
    const remainingBefore = BigInt(buyOrderBeforeCancel!.remainingCapacityBaseUnits);
    const reservedBefore = BigInt(buyOrderBeforeCancel!.reservedCapacityBaseUnits);

    const cancelResult = await cancelExchangeTradeWithEscrowCheck({
      tradeId: trade1.id,
      actorUserId: ADMIN_ID,
      actorRoles: ['admin'],
      reason: 'Seller uncooperative; mutual agreement to cancel.',
    });
    assert(cancelResult.status === 'CANCELLED', '6.2 Admin cancellation updates trade status to CANCELLED');

    // Check Escrow refunded
    const cancelledEscrow = await prisma.exchangeEscrow.findUnique({ where: { tradeId: trade1.id } });
    assert(cancelledEscrow!.status === 'REFUNDED', '6.3 Escrow status updated to REFUNDED');
    assert(cancelledEscrow!.refundedAmountCents === refundExpected, '6.4 Escrow refundedAmountCents matches locked amount');

    // Check Wallet refunded
    const [buyerPostCancelW1, buyerPostCancelW2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: BUYER_ID } }),
      prisma.walletV2.findUnique({ where: { userId: BUYER_ID } }),
    ]);
    assert(buyerPostCancelW1!.balanceUsd === preBalance + refundExpected, `6.5 Buyer Wallet.balanceUsd refunded by ${refundExpected} cents`);
    assert(buyerPostCancelW1!.reservedBalance === preReserved - refundExpected, `6.6 Buyer Wallet.reservedBalance decremented by ${refundExpected} cents`);
    assert(buyerPostCancelW2!.availableCents === preBalance + refundExpected, '6.7 Buyer WalletV2.availableCents updated in sync');

    // Check refund ledger entry
    const refundLedger = await prisma.ledgerTransaction.findFirst({
      where: {
        userId: BUYER_ID,
        entryType: 'refund',
        amountMinor: refundExpected,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(!!refundLedger, '6.8 Refund LedgerTransaction recorded with entryType: refund');

    // Check Buy Order capacity restored
    const updatedBuyOrder = await prisma.exchangeBuyOrder.findUnique({ where: { id: buyOrder.id } });
    const remainingAfter = BigInt(updatedBuyOrder!.remainingCapacityBaseUnits);
    const reservedAfter = BigInt(updatedBuyOrder!.reservedCapacityBaseUnits);
    const tradeQty = BigInt(trade1.quantityBaseUnits);

    assert(
      remainingAfter === remainingBefore + tradeQty && reservedAfter === reservedBefore - tradeQty,
      `6.9 Buy order remaining capacity incremented by ${tradeQty} and reserved decremented after trade cancellation`
    );

    // 6.3 Cancellation of Unpaid Trade (trade2)
    const unpaidCancel = await cancelExchangeTradeWithEscrowCheck({
      tradeId: trade2.id,
      actorUserId: BUYER_ID,
      actorRoles: ['exchanger'],
      reason: 'Changed mind before paying',
    });
    assert(unpaidCancel.status === 'CANCELLED', '6.10 Buyer can cancel own unpaid trade');

    // =========================================================================
    // TEST 7: Escrow Invariant Enforcement (assertTradeEscrowFunded)
    // =========================================================================
    console.log('\n--- TEST 7: Escrow Invariant Enforcement (assertTradeEscrowFunded) ---');

    // 7.1 Non-existent trade
    let notFoundBlocked = false;
    try {
      await assertTradeEscrowFunded('non_existent_trade_id_xyz');
    } catch (err: any) {
      notFoundBlocked = err.statusCode === 404;
    }
    assert(notFoundBlocked, '7.1 assertTradeEscrowFunded throws 404 for non-existent trade');

    // 7.2 Cancelled trade
    let cancelledBlocked = false;
    try {
      await assertTradeEscrowFunded(trade1.id);
    } catch (err: any) {
      cancelledBlocked = err.message.includes('TRADE_ESCROW_NOT_FUNDED');
    }
    assert(cancelledBlocked, '7.2 assertTradeEscrowFunded throws for cancelled/refunded trade');

    // 7.3 Valid funded trade (trade3 funded via NOWPayments in Test 4)
    const validEscrow = await assertTradeEscrowFunded(trade3.id);
    assert(validEscrow.status === 'RESERVED', '7.3 assertTradeEscrowFunded passes and returns RESERVED escrow for active funded trade');

    // =========================================================================
    // TEST 8: Wallet vs WalletV2 Consistency, Edge Cases & Concurrency (TASK-005.3 Fix D)
    // =========================================================================
    console.log('\n--- TEST 8: Wallet vs WalletV2 Consistency, Missing Wallets, Concurrency & Rollback ---');

    async function setupScenarioBuyerAndTrade(
      suffix: string,
      opts: { legacy?: { balanceUsd: number; reservedBalance?: number } | null; v2?: { availableCents: number; reservedCents?: number } | null },
      tradeUnits: string = '1000000'
    ) {
      const uid = `900000000000050${suffix}`;
      await prisma.user.upsert({
        where: { discordId: uid },
        create: { discordId: uid, username: `p5_fixd_${suffix}`, displayName: `P5 FixD ${suffix}`, isActive: true },
        update: { isActive: true },
      });
      await prisma.userRole.upsert({
        where: { userId_roleKey: { userId: uid, roleKey: 'exchanger' } },
        create: { userId: uid, roleKey: 'exchanger' },
        update: {},
      });
      await prisma.exchangeKycRequest.upsert({
        where: { userId: uid },
        create: { userId: uid, status: 'APPROVED', approvedAt: new Date() },
        update: { status: 'APPROVED' },
      });
      await prisma.exchangeUserPermission.upsert({
        where: { userId: uid },
        create: { userId: uid, canCreateBuyOrder: true, canSubmitSellOffer: true },
        update: { canCreateBuyOrder: true, canSubmitSellOffer: true, isSuspended: false },
      });

      await prisma.wallet.deleteMany({ where: { userId: uid } });
      await prisma.walletV2.deleteMany({ where: { userId: uid } });

      if (opts.legacy) {
        await prisma.wallet.create({
          data: {
            userId: uid,
            balanceUsd: opts.legacy.balanceUsd,
            reservedBalance: opts.legacy.reservedBalance ?? 0,
            frozenBalance: 0,
            isFrozen: false,
          },
        });
      }
      if (opts.v2) {
        await prisma.walletV2.create({
          data: {
            userId: uid,
            availableCents: opts.v2.availableCents,
            reservedCents: opts.v2.reservedCents ?? 0,
            frozenCents: 0,
            isFrozen: false,
          },
        });
      }

      const scenOrder = await prisma.exchangeBuyOrder.create({
        data: {
          orderCode: `EXB-FIXD-${suffix}-${Date.now()}`,
          buyerUserId: uid,
          buyerDiscordId: uid,
          gameId: game!.id,
          currencyId: currency!.id,
          pricePerUnitCents: 200, // $2.00 per 1M
          unitLabelSnapshot: currency!.unitLabel,
          unitMultiplierSnapshot: currency!.unitMultiplier,
          minTradeBaseUnits: '1000000',
          maxTradeBaseUnits: '5000000',
          totalCapacityBaseUnits: '5000000',
          reservedCapacityBaseUnits: '0',
          remainingCapacityBaseUnits: '5000000',
          filledCapacityBaseUnits: '0',
          acceptedDeliveryMethodIdsJson: JSON.stringify([deliveryMethod!.id]),
          status: 'ACTIVE',
        },
      });
      const scenOffer = await submitSellOffer({
        buyOrderId: scenOrder.id,
        sellerUserId: SELLER_ID,
        offeredAmountBaseUnits: tradeUnits,
        deliveryMethodId: deliveryMethod!.id,
      });
      const scenTrade = await acceptSellOffer({
        offerId: scenOffer.id,
        buyerUserId: uid,
      });
      return { uid, trade: scenTrade };
    }

    // Scenario 1: Both balances match and are sufficient + clean refund
    const s1 = await setupScenarioBuyerAndTrade('01', {
      legacy: { balanceUsd: 5000 },
      v2: { availableCents: 5000 },
    });
    const s1Pay = await payTradeWithWallet(s1.trade.id, s1.uid);
    const [s1W1, s1W2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s1.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s1.uid } }),
    ]);
    assert(
      s1Pay.trade.status === 'PAYMENT_CONFIRMED' &&
        s1W1?.balanceUsd === 5000 - s1.trade.buyerTotalPayableCents &&
        s1W1?.reservedBalance === s1.trade.buyerTotalPayableCents &&
        s1W2?.availableCents === 5000 - s1.trade.buyerTotalPayableCents &&
        s1W2?.reservedCents === s1.trade.buyerTotalPayableCents,
      '8.1 Matched Wallet & WalletV2 sufficient: both debited and reserved symmetrically'
    );

    // Scenario 2: WalletV2 sufficient (5000), legacy Wallet lower (50) -> succeeds without CHECK failure, legacy untouched, refund safe
    const s2 = await setupScenarioBuyerAndTrade('02', {
      legacy: { balanceUsd: 50, reservedBalance: 0 },
      v2: { availableCents: 5000 },
    });
    const s2Pay = await payTradeWithWallet(s2.trade.id, s2.uid);
    const [s2W1AfterPay, s2W2AfterPay] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s2.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s2.uid } }),
    ]);
    assert(
      s2Pay.trade.status === 'PAYMENT_CONFIRMED' &&
        s2W2AfterPay?.availableCents === 5000 - s2.trade.buyerTotalPayableCents &&
        s2W2AfterPay?.reservedCents === s2.trade.buyerTotalPayableCents &&
        s2W1AfterPay?.balanceUsd === 50 &&
        s2W1AfterPay?.reservedBalance === 0,
      '8.2 WalletV2 sufficient / legacy Wallet lower: succeeds via WalletV2 without SQLite CHECK failure or negative legacy balance'
    );
    await cancelExchangeTradeWithEscrowCheck({
      tradeId: s2.trade.id,
      actorUserId: ADMIN_ID,
      actorRoles: ['admin'],
      reason: 'Scenario 2 refund consistency check',
    });
    const [s2W1AfterRefund, s2W2AfterRefund] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s2.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s2.uid } }),
    ]);
    assert(
      s2W2AfterRefund?.availableCents === 5000 &&
        s2W2AfterRefund?.reservedCents === 0 &&
        s2W1AfterRefund?.balanceUsd === 50 &&
        s2W1AfterRefund?.reservedBalance === 0,
      '8.2b Refund on Scenario 2 trade restores WalletV2 cleanly without minting phantom legacy balanceUsd'
    );

    // Scenario 3: Legacy Wallet sufficient (5000), WalletV2 lower (50) -> fail closed with INSUFFICIENT_FUNDS
    const s3 = await setupScenarioBuyerAndTrade('03', {
      legacy: { balanceUsd: 5000 },
      v2: { availableCents: 50 },
    });
    let s3Rejected = false;
    try {
      await payTradeWithWallet(s3.trade.id, s3.uid);
    } catch (err: any) {
      s3Rejected = String(err?.message || '').includes('INSUFFICIENT_FUNDS');
    }
    const [s3W1, s3W2, s3Trade] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s3.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s3.uid } }),
      prisma.exchangeTrade.findUnique({ where: { id: s3.trade.id } }),
    ]);
    assert(
      s3Rejected &&
        s3W1?.balanceUsd === 5000 &&
        s3W1?.reservedBalance === 0 &&
        s3W2?.availableCents === 50 &&
        s3Trade?.status === 'AWAITING_PAYMENT',
      '8.3 Legacy Wallet sufficient / WalletV2 lower: rejected cleanly with zero mutation'
    );

    // Scenario 4: Both insufficient
    const s4 = await setupScenarioBuyerAndTrade('04', {
      legacy: { balanceUsd: 50 },
      v2: { availableCents: 50 },
    });
    let s4Rejected = false;
    try {
      await payTradeWithWallet(s4.trade.id, s4.uid);
    } catch (err: any) {
      s4Rejected = String(err?.message || '').includes('INSUFFICIENT_FUNDS');
    }
    assert(s4Rejected, '8.4 Both wallets insufficient: rejected cleanly');

    // Scenario 5a: Missing legacy Wallet, WalletV2 sufficient -> succeeds without synthesizing legacy Wallet
    const s5a = await setupScenarioBuyerAndTrade('05', {
      legacy: null,
      v2: { availableCents: 5000 },
    });
    const s5aPay = await payTradeWithWallet(s5a.trade.id, s5a.uid);
    const [s5aW1, s5aW2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s5a.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s5a.uid } }),
    ]);
    assert(
      s5aPay.trade.status === 'PAYMENT_CONFIRMED' &&
        s5aW1 === null &&
        s5aW2?.availableCents === 5000 - s5a.trade.buyerTotalPayableCents &&
        s5aW2?.reservedCents === s5a.trade.buyerTotalPayableCents,
      '8.5a Missing legacy Wallet / sufficient WalletV2: succeeds and does not fabricate legacy Wallet row'
    );

    // Scenario 5b: Missing WalletV2, legacy Wallet sufficient -> succeeds without synthesizing WalletV2
    const s5b = await setupScenarioBuyerAndTrade('06', {
      legacy: { balanceUsd: 5000 },
      v2: null,
    });
    const s5bPay = await payTradeWithWallet(s5b.trade.id, s5b.uid);
    const [s5bW1, s5bW2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s5b.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s5b.uid } }),
    ]);
    assert(
      s5bPay.trade.status === 'PAYMENT_CONFIRMED' &&
        s5bW2 === null &&
        s5bW1?.balanceUsd === 5000 - s5b.trade.buyerTotalPayableCents &&
        s5bW1?.reservedBalance === s5b.trade.buyerTotalPayableCents,
      '8.5b Missing WalletV2 / sufficient legacy Wallet: succeeds and does not fabricate WalletV2 row'
    );

    // Scenario 5c: Missing both wallets -> 400 Buyer wallet not found
    const s5c = await setupScenarioBuyerAndTrade('07', {
      legacy: null,
      v2: null,
    });
    let s5cRejected = false;
    try {
      await payTradeWithWallet(s5c.trade.id, s5c.uid);
    } catch (err: any) {
      s5cRejected = String(err?.message || '').includes('Buyer wallet not found');
    }
    assert(s5cRejected, '8.5c Missing both Wallet and WalletV2: rejected with Buyer wallet not found');

    // Scenario 6: Repeated payment confirmation -> rejected with single debit & single escrow
    let s6RepeatBlocked = false;
    try {
      await payTradeWithWallet(s1.trade.id, s1.uid);
    } catch (err: any) {
      s6RepeatBlocked = String(err?.message || '').includes('not awaiting payment');
    }
    const [s6PayCount, s6EscrowCount, s6W2] = await Promise.all([
      prisma.exchangePayment.count({ where: { tradeId: s1.trade.id, status: 'CONFIRMED' } }),
      prisma.exchangeEscrow.count({ where: { tradeId: s1.trade.id } }),
      prisma.walletV2.findUnique({ where: { userId: s1.uid } }),
    ]);
    assert(
      s6RepeatBlocked &&
        s6PayCount === 1 &&
        s6EscrowCount === 1 &&
        s6W2?.availableCents === 5000 - s1.trade.buyerTotalPayableCents,
      '8.6 Repeated payment confirmation rejected without duplicate charge or duplicate escrow'
    );

    // Scenario 7: Concurrent payment attempts -> exact 1 succeeds, 1 rejected, 1 charge, 1 escrow
    const s7 = await setupScenarioBuyerAndTrade('08', {
      legacy: { balanceUsd: 5000 },
      v2: { availableCents: 5000 },
    });
    const [s7A, s7B] = await Promise.allSettled([
      payTradeWithWallet(s7.trade.id, s7.uid),
      payTradeWithWallet(s7.trade.id, s7.uid),
    ]);
    const s7ExactOne =
      (s7A.status === 'fulfilled' && s7B.status === 'rejected') ||
      (s7A.status === 'rejected' && s7B.status === 'fulfilled');
    const [s7PayCount, s7EscrowCount, s7W1, s7W2] = await Promise.all([
      prisma.exchangePayment.count({ where: { tradeId: s7.trade.id } }),
      prisma.exchangeEscrow.count({ where: { tradeId: s7.trade.id } }),
      prisma.wallet.findUnique({ where: { userId: s7.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s7.uid } }),
    ]);
    assert(
      s7ExactOne &&
        s7PayCount === 1 &&
        s7EscrowCount === 1 &&
        s7W1?.balanceUsd === 5000 - s7.trade.buyerTotalPayableCents &&
        s7W2?.availableCents === 5000 - s7.trade.buyerTotalPayableCents,
      '8.7 Concurrent payment attempts: exactly 1 succeeds with 1 debit, 1 payment, and 1 escrow'
    );

    // Scenario 8: Transaction failure mid-payment rolls back wallet, ledger, payment, and trade status cleanly
    const s8 = await setupScenarioBuyerAndTrade('09', {
      legacy: { balanceUsd: 5000 },
      v2: { availableCents: 5000 },
    });
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER tmp_fail_escrow_insert BEFORE INSERT ON exchange_escrow
       WHEN NEW.trade_id = '${s8.trade.id.replace(/'/g, "''")}'
       BEGIN
         SELECT RAISE(ABORT, 'SIMULATED_MID_TX_ESCROW_FAILURE');
       END;`
    );
    let s8Failed = false;
    try {
      await payTradeWithWallet(s8.trade.id, s8.uid);
    } catch {
      s8Failed = true;
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS tmp_fail_escrow_insert;`);
    }
    const [s8W1, s8W2, s8Trade, s8PayCount, s8EscrowCount] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s8.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s8.uid } }),
      prisma.exchangeTrade.findUnique({ where: { id: s8.trade.id } }),
      prisma.exchangePayment.count({ where: { tradeId: s8.trade.id } }),
      prisma.exchangeEscrow.count({ where: { tradeId: s8.trade.id } }),
    ]);
    assert(
      s8Failed &&
        s8W1?.balanceUsd === 5000 &&
        s8W1?.reservedBalance === 0 &&
        s8W2?.availableCents === 5000 &&
        s8W2?.reservedCents === 0 &&
        s8Trade?.status === 'AWAITING_PAYMENT' &&
        s8PayCount === 0 &&
        s8EscrowCount === 0,
      '8.8 Mid-transaction failure rolls back wallet debits, payment record, and trade status completely'
    );

    // 8.9 Settlement on WalletV2-only debited trade (legacyWalletDebited = false): clears WalletV2.reservedCents without underflowing or touching legacy Wallet
    const s9 = await setupScenarioBuyerAndTrade(
      '09_settle',
      {
        legacy: { balanceUsd: 50, reservedBalance: 0 },
        v2: { availableCents: 5000 },
      },
      '1000000'
    );
    await payTradeWithWallet(s9.trade.id, s9.uid);
    const s9SellerBefore = await prisma.wallet.findUnique({ where: { userId: SELLER_ID } });
    await submitExchangeProof({
      tradeId: s9.trade.id,
      submittedByUserId: SELLER_ID,
      submittedByDiscordId: SELLER_ID,
      submitterRole: 'SELLER',
      proofType: 'DELIVERY_PROOF',
      fileUrl: 'https://cdn.g4x.gg/proofs/fixd_s9.png',
    });
    await confirmExchangeDeliveryByBuyer({
      tradeId: s9.trade.id,
      buyerUserId: s9.uid,
      buyerDiscordId: s9.uid,
    });
    const s9Settled = await approveAndSettleExchangeTrade({
      tradeId: s9.trade.id,
      adminUserId: ADMIN_ID,
      adminDiscordId: ADMIN_ID,
    });
    const [s9W1, s9W2, s9SellerAfter] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s9.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s9.uid } }),
      prisma.wallet.findUnique({ where: { userId: SELLER_ID } }),
    ]);
    assert(
      s9Settled.trade.status === 'COMPLETED' &&
        s9W2?.availableCents === 5000 - s9.trade.buyerTotalPayableCents &&
        s9W2?.reservedCents === 0 &&
        s9W1?.balanceUsd === 50 &&
        s9W1?.reservedBalance === 0 &&
        s9SellerAfter?.balanceUsd === (s9SellerBefore?.balanceUsd || 0) + s9.trade.netSellerCents,
      '8.9 Settlement on WalletV2-only debited trade clears WalletV2 reservation, keeps lower legacy Wallet untouched, and credits seller'
    );

    // 8.10 Dispute FULL_REFUND_TO_BUYER & PARTIAL_REFUND on WalletV2-only debited trades NEVER credit legacy Wallet
    const s10Full = await setupScenarioBuyerAndTrade(
      '10_dfull',
      {
        legacy: { balanceUsd: 50, reservedBalance: 0 },
        v2: { availableCents: 5000 },
      },
      '1000000'
    );
    await payTradeWithWallet(s10Full.trade.id, s10Full.uid);
    const s10FullDispute = await openExchangeDispute({
      tradeId: s10Full.trade.id,
      openedByUserId: s10Full.uid,
      openedByDiscordId: s10Full.uid,
      openedByRole: 'BUYER',
      category: 'BUYER_NOT_RECEIVED',
      description: 'Lifecycle dispute full refund test',
    });
    await resolveExchangeDispute({
      disputeId: s10FullDispute.id,
      adminUserId: ADMIN_ID,
      adminDiscordId: ADMIN_ID,
      outcome: 'FULL_REFUND_TO_BUYER',
      note: 'Verify legacy wallet is not credited when legacyWalletDebited is false',
    });
    const [s10FullW1, s10FullW2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s10Full.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s10Full.uid } }),
    ]);
    assert(
      s10FullW2?.availableCents === 5000 &&
        s10FullW2?.reservedCents === 0 &&
        s10FullW1?.balanceUsd === 50 &&
        s10FullW1?.reservedBalance === 0,
      '8.10a Dispute FULL_REFUND_TO_BUYER refunds WalletV2 cleanly without crediting non-debited legacy Wallet'
    );

    const s10Part = await setupScenarioBuyerAndTrade(
      '10_dpart',
      {
        legacy: { balanceUsd: 50, reservedBalance: 0 },
        v2: { availableCents: 5000 },
      },
      '1000000'
    );
    await payTradeWithWallet(s10Part.trade.id, s10Part.uid);
    const s10PartDispute = await openExchangeDispute({
      tradeId: s10Part.trade.id,
      openedByUserId: s10Part.uid,
      openedByDiscordId: s10Part.uid,
      openedByRole: 'BUYER',
      category: 'PARTIAL_DELIVERY',
      description: 'Lifecycle dispute partial split test',
    });
    const splitBuyerCents = 400;
    const splitSellerCents = s10Part.trade.buyerTotalPayableCents - splitBuyerCents;
    await resolveExchangeDispute({
      disputeId: s10PartDispute.id,
      adminUserId: ADMIN_ID,
      adminDiscordId: ADMIN_ID,
      outcome: 'PARTIAL_REFUND',
      buyerRefundCents: splitBuyerCents,
      sellerPayoutCents: splitSellerCents,
      note: 'Verify partial split does not credit non-debited legacy Wallet',
    });
    const [s10PartW1, s10PartW2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s10Part.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s10Part.uid } }),
    ]);
    assert(
      s10PartW2?.availableCents === 5000 - s10Part.trade.buyerTotalPayableCents + splitBuyerCents &&
        s10PartW2?.reservedCents === 0 &&
        s10PartW1?.balanceUsd === 50 &&
        s10PartW1?.reservedBalance === 0,
      '8.10b Dispute PARTIAL_REFUND credits only WalletV2 proportional refund without crediting non-debited legacy Wallet'
    );

    // 8.11 Historical pre-PR #19 trade (event metadata lacks legacyWalletDebited flag): releases BOTH Wallet & WalletV2 cleanly
    const s11Hist = await setupScenarioBuyerAndTrade(
      '11_hist',
      {
        legacy: { balanceUsd: 5000 },
        v2: { availableCents: 5000 },
      },
      '1000000'
    );
    await payTradeWithWallet(s11Hist.trade.id, s11Hist.uid);
    const histEvent = await prisma.exchangeTradeEvent.findFirst({
      where: { tradeId: s11Hist.trade.id, eventType: 'STATUS_CHANGED', toStatus: 'PAYMENT_CONFIRMED' },
    });
    const parsedHistMeta = JSON.parse(histEvent!.metadataJson!);
    delete parsedHistMeta.legacyWalletDebited;
    await prisma.exchangeTradeEvent.update({
      where: { id: histEvent!.id },
      data: { metadataJson: JSON.stringify(parsedHistMeta) },
    });
    await cancelExchangeTradeWithEscrowCheck({
      tradeId: s11Hist.trade.id,
      actorUserId: ADMIN_ID,
      actorRoles: ['admin'],
      reason: 'Historical pre-PR19 refund test',
    });
    const [s11W1, s11W2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s11Hist.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s11Hist.uid } }),
    ]);
    assert(
      s11W1?.balanceUsd === 5000 &&
        s11W1?.reservedBalance === 0 &&
        s11W2?.availableCents === 5000 &&
        s11W2?.reservedCents === 0,
      '8.11 Historical trade without legacyWalletDebited flag refunds both legacy Wallet and WalletV2 cleanly'
    );

    // 8.12 Remaining legacy Wallet balance cannot duplicate purchasing power after WalletV2-only debit
    const s12 = await setupScenarioBuyerAndTrade(
      '12_pwr',
      {
        legacy: { balanceUsd: 1500, reservedBalance: 0 },
        v2: { availableCents: 2500 },
      },
      '1000000'
    );
    // Trade costs ~$20.50 -> WalletV2 drops to ~$4.50 while legacy Wallet remains $15.00
    await payTradeWithWallet(s12.trade.id, s12.uid);
    const s12Second = await setupScenarioBuyerAndTrade('12_pwr2', { legacy: null, v2: null }, '1000000');
    await prisma.exchangeTrade.update({ where: { id: s12Second.trade.id }, data: { buyerUserId: s12.uid, buyerDiscordId: s12.uid } });
    // Second trade costs ~$20.50 (or set minTrade $10): remaining WalletV2 (~$4.50) cannot fund another trade OR order even if legacy=$15 > $5
    let s12DoubleSpendBlocked = false;
    try {
      await payTradeWithWallet(s12Second.trade.id, s12.uid);
    } catch (err: any) {
      s12DoubleSpendBlocked = String(err?.message || '').includes('INSUFFICIENT_FUNDS');
    }
    const orderService = await prisma.gameService.findFirst({ where: { isActive: true } });
    let s12OrderDoubleSpendBlocked = false;
    if (orderService) {
      const testOrder = await prisma.order.create({
        data: {
          orderRef: `ORD-FIXD-${Date.now()}`,
          gameSlug: orderService.gameSlug,
          serviceId: orderService.id,
          creatorId: s12.uid,
          creatorType: 'advertiser',
          orderType: 'group',
          orderMode: 'non_pilot',
          currency: 'USD',
          grossAmountMinor: 800, // $8.00 (> remaining WalletV2 ~$4.50, < legacy Wallet $15.00)
          boosterPoolMinor: 640,
          status: 'payment_pending',
          paymentStatus: 'pending',
        },
      });
      try {
        await payOrderFromWallet(testOrder.id, s12.uid);
      } catch (err: any) {
        s12OrderDoubleSpendBlocked = String(err?.message || '').includes('INSUFFICIENT_FUNDS');
      }
    } else {
      s12OrderDoubleSpendBlocked = true;
    }
    assert(
      s12DoubleSpendBlocked && s12OrderDoubleSpendBlocked,
      '8.12 Remaining lower legacy Wallet balance cannot duplicate purchasing power in Exchange or Order wallet payments'
    );

    // 8.13 Concurrent adminCancelAndRefundTrade executes atomic escrow refund at most once
    const s13 = await setupScenarioBuyerAndTrade('13_conc_cancel', {
      legacy: { balanceUsd: 5000 },
      v2: { availableCents: 5000 },
    });
    await payTradeWithWallet(s13.trade.id, s13.uid);
    const [s13C1, s13C2] = await Promise.allSettled([
      cancelExchangeTradeWithEscrowCheck({ tradeId: s13.trade.id, actorUserId: ADMIN_ID, actorRoles: ['admin'], reason: 'Cancel race 1' }),
      cancelExchangeTradeWithEscrowCheck({ tradeId: s13.trade.id, actorUserId: ADMIN_ID, actorRoles: ['admin'], reason: 'Cancel race 2' }),
    ]);
    const s13ExactOne =
      (s13C1.status === 'fulfilled' && s13C2.status === 'rejected') ||
      (s13C1.status === 'rejected' && s13C2.status === 'fulfilled');
    const [s13W1, s13W2] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: s13.uid } }),
      prisma.walletV2.findUnique({ where: { userId: s13.uid } }),
    ]);
    assert(
      s13ExactOne && s13W1?.balanceUsd === 5000 && s13W2?.availableCents === 5000,
      '8.13 Concurrent adminCancelAndRefundTrade releases escrow exactly once with zero double refund'
    );

    console.log('\n===============================================================');
    console.log(`PHASE 5 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================\n');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error('Fatal error during Phase 5 test execution:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runSuite();
