import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Wallet, CheckCircle2, ArrowRight, AlertCircle, Lock, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  fetchWithdrawalOverview,
  requestWithdrawalQuote,
  confirmWithdrawalRequest,
} from '../../services/withdraw';
import { fetchWalletOverview } from '../../services/wallet';
import type { WithdrawalOverviewResponse, WithdrawalQuoteData } from '../../types/withdraw';
import {
  IdentityRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  IdentityScopedValue,
} from '../../utils/userStateGuard';

interface QuickWithdrawModalProps {
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface QuickWithdrawAuthoritativeState {
  overview: WithdrawalOverviewResponse;
  isFrozen: boolean;
  frozenUsd: string;
}

interface BoundWithdrawalQuote {
  quote: WithdrawalQuoteData;
  ownerUserId: string;
  payoutMethod: 'USDT_BEP20' | 'IRT_BANK';
  requestedUsdCents: number;
  normalizedDestination: string;
}

function normalizeDestinationValue(method: 'USDT_BEP20' | 'IRT_BANK', raw: string): string {
  const trimmed = raw.trim();
  if (method === 'USDT_BEP20') return trimmed.toLowerCase();
  return trimmed.replace(/[\s-]/g, '').toUpperCase();
}

export const QuickWithdrawModal: React.FC<QuickWithdrawModalProps> = ({
  onClose,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const currentUserId = status === 'authenticated' ? user?.discordId ?? null : null;

  const trackerRef = useRef(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== currentUserId) {
    trackerRef.current.setActiveUser(currentUserId);
  }
  const singleFlightRef = useRef(false);

  const [scopedState, setScopedState] = useState<IdentityScopedValue<QuickWithdrawAuthoritativeState | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [method, setMethod] = useState<'USDT_BEP20' | 'IRT_BANK'>('USDT_BEP20');
  const methodRef = useRef<'USDT_BEP20' | 'IRT_BANK'>(method);
  methodRef.current = method;

  const [amount, setAmount] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [accountHolder, setAccountHolder] = useState('');

  const [scopedQuote, setScopedQuote] = useState<IdentityScopedValue<BoundWithdrawalQuote | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scopedConfirmed, setScopedConfirmed] = useState<
    IdentityScopedValue<{ ref: string; usd: string } | null>
  >(() => createIdentityScoped(null, null));

  const authState = readIdentityScoped(scopedState, currentUserId, null);
  const boundQuote = readIdentityScoped(scopedQuote, currentUserId, null);
  const quote = boundQuote?.quote ?? null;
  const confirmedInfo = readIdentityScoped(scopedConfirmed, currentUserId, null);

  const availableCents = authState?.overview?.wallet?.availableCents ?? 0;
  const eligibleCents = authState?.overview?.wallet?.eligibleWithdrawalCents ?? availableCents;
  const maxWithdrawableCents = Math.max(0, Math.min(availableCents, eligibleCents));
  const availableUsd = authState?.overview?.wallet?.availableUsd ?? '0.00';
  const eligibleUsd = authState?.overview?.wallet?.eligibleWithdrawalUsd ?? availableUsd;
  const isAuthoritativeWalletVerified = Boolean(currentUserId && authState && !loadError);
  const isFrozen = authState ? authState.isFrozen : true;
  const frozenUsd = authState?.frozenUsd ?? '0.00';

  const loadAuthoritativeOverview = useCallback(async () => {
    if (!currentUserId) {
      setScopedState(createIdentityScoped(null, null));
      setLoadingOverview(false);
      setLoadError('Authentication session required before requesting a withdrawal.');
      return;
    }

    const req = trackerRef.current.begin('quick-withdraw-overview', currentUserId);
    setLoadingOverview(true);
    setLoadError(null);

    try {
      const [withdrawRes, walletRes] = await Promise.all([
        fetchWithdrawalOverview({ signal: req.signal }),
        fetchWalletOverview({ signal: req.signal }),
      ]);
      if (!trackerRef.current.isCurrent('quick-withdraw-overview', req.generation, req.expectedUserId)) {
        return;
      }

      const hasValidWithdraw = Boolean(withdrawRes && withdrawRes.success && withdrawRes.wallet);
      const hasValidWallet = Boolean(
        walletRes && walletRes.success && walletRes.wallet && typeof walletRes.wallet.isFrozen === 'boolean'
      );

      if (!hasValidWithdraw || !hasValidWallet) {
        setScopedState(createIdentityScoped(req.expectedUserId, null));
        setLoadError(
          'Unable to verify wallet frozen status and withdrawal eligibility. Withdrawals are disabled until verification succeeds.'
        );
        return;
      }

      const pref = withdrawRes.payoutPreference;
      const resolvedFrozen: boolean = walletRes.wallet.isFrozen === true;
      const resolvedFrozenUsd = walletRes.wallet.frozenUsd || '0.00';

      setScopedState(
        createIdentityScoped(req.expectedUserId, {
          overview: withdrawRes,
          isFrozen: resolvedFrozen,
          frozenUsd: resolvedFrozenUsd,
        })
      );

      // Prefill ONLY from authenticated user's real saved payout preferences
      if (pref?.cryptoAddress && methodRef.current === 'USDT_BEP20') {
        setDestinationAddress((prev) => (prev ? prev : pref.cryptoAddress || ''));
      } else if (pref?.bankIban && methodRef.current === 'IRT_BANK') {
        setDestinationAddress((prev) => (prev ? prev : pref.bankIban || ''));
      }
      if (pref?.bankAccountHolder) {
        setAccountHolder((prev) => (prev ? prev : pref.bankAccountHolder || ''));
      }
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        !trackerRef.current.isCurrent('quick-withdraw-overview', req.generation, req.expectedUserId)
      ) {
        return;
      }
      setScopedState(createIdentityScoped(req.expectedUserId, null));
      setLoadError(
        err instanceof Error
          ? `${err.message} Withdrawals are blocked until wallet eligibility is verified.`
          : 'Unable to verify wallet frozen status and eligibility. Withdrawals are blocked.'
      );
    } finally {
      if (trackerRef.current.isCurrent('quick-withdraw-overview', req.generation, req.expectedUserId)) {
        setLoadingOverview(false);
      }
    }
  }, [currentUserId]);

  // Reset form & load authoritative data per authenticated user
  useEffect(() => {
    trackerRef.current.setActiveUser(currentUserId);
    singleFlightRef.current = false;
    setIsSubmitting(false);
    setAmount('');
    setDestinationAddress('');
    setAccountHolder('');
    setScopedQuote(createIdentityScoped(currentUserId, null));
    setSubmitError(null);
    setScopedConfirmed(createIdentityScoped(currentUserId, null));
    setScopedState(createIdentityScoped(currentUserId, null));

    void loadAuthoritativeOverview();

    return () => {
      trackerRef.current.invalidateAll();
    };
  }, [currentUserId, loadAuthoritativeOverview]);

  const invalidatePendingQuote = () => {
    trackerRef.current.invalidate('quick-withdraw-quote');
    setScopedQuote(createIdentityScoped(currentUserId, null));
  };

  const handleMethodSwitch = (nextMethod: 'USDT_BEP20' | 'IRT_BANK') => {
    if (singleFlightRef.current || isSubmitting) return;
    invalidatePendingQuote();
    setMethod(nextMethod);
    setSubmitError(null);
    const pref = authState?.overview?.payoutPreference;
    if (nextMethod === 'USDT_BEP20') {
      setDestinationAddress(pref?.cryptoAddress || '');
    } else {
      setDestinationAddress(pref?.bankIban || '');
      setAccountHolder(pref?.bankAccountHolder || '');
    }
  };

  const handlePreset = (pct: number) => {
    if (isSubmitting || !isAuthoritativeWalletVerified || isFrozen) return;
    invalidatePendingQuote();
    if (maxWithdrawableCents <= 0) {
      setAmount('0.00');
      return;
    }
    const presetCents = Math.floor(maxWithdrawableCents * pct);
    setAmount((presetCents / 100).toFixed(2));
    setSubmitError(null);
  };

  const handleRequestQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (singleFlightRef.current || isSubmitting || !currentUserId) return;
    setSubmitError(null);

    if (!isAuthoritativeWalletVerified || !authState) {
      setSubmitError('Authoritative wallet status could not be verified. Retry verification before requesting a quote.');
      return;
    }

    if (authState.isFrozen) {
      setSubmitError(`Your wallet balance is currently frozen ($${frozenUsd}). Withdrawals are blocked.`);
      return;
    }

    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSubmitError('Please enter a valid positive USD withdrawal amount.');
      return;
    }

    const requestedUsdCents = Math.round(parsed * 100);
    if (requestedUsdCents < 100) {
      setSubmitError('Minimum withdrawal amount is $1.00 USD.');
      return;
    }
    if (requestedUsdCents > availableCents) {
      setSubmitError(
        `Requested amount ($${(requestedUsdCents / 100).toFixed(2)}) exceeds available balance ($${availableUsd}).`
      );
      return;
    }
    if (requestedUsdCents > eligibleCents) {
      setSubmitError(
        `Requested amount ($${(requestedUsdCents / 100).toFixed(2)}) exceeds eligible withdrawal balance ($${eligibleUsd}).`
      );
      return;
    }

    const trimmedDest = destinationAddress.trim();
    if (!trimmedDest) {
      setSubmitError(
        method === 'USDT_BEP20'
          ? 'Please enter your BEP-20 (0x...) wallet address.'
          : 'Please enter your Iranian IBAN (IR...) or 16-digit bank card.'
      );
      return;
    }

    if (method === 'USDT_BEP20' && !/^0x[0-9a-fA-F]{40}$/.test(trimmedDest)) {
      setSubmitError('Invalid BEP-20 address format. Expected 0x followed by 40 hex characters.');
      return;
    }

    if (method === 'IRT_BANK') {
      const cleanIrt = trimmedDest.replace(/[\s-]/g, '').toUpperCase();
      if (!/^IR\d{24}$/.test(cleanIrt) && !/^\d{16}$/.test(cleanIrt)) {
        setSubmitError('Invalid IRT destination. Enter an IR24-digit IBAN (IR...) or 16-digit card number.');
        return;
      }
    }

    const requestedMethod = method;
    const expectedNormalizedDest = normalizeDestinationValue(requestedMethod, trimmedDest);

    singleFlightRef.current = true;
    setIsSubmitting(true);
    const req = trackerRef.current.begin('quick-withdraw-quote', currentUserId);
    try {
      const res = await requestWithdrawalQuote({
        payoutMethod: requestedMethod,
        requestedUsdCents,
        destinationAddress: trimmedDest,
        destinationAccountHolder: requestedMethod === 'IRT_BANK' ? accountHolder.trim() || undefined : undefined,
      });
      if (!trackerRef.current.isCurrent('quick-withdraw-quote', req.generation, req.expectedUserId)) {
        return;
      }
      if (res && res.success && res.quote) {
        const ownerUserId = req.expectedUserId ?? currentUserId;
        if (!ownerUserId) return;
        setScopedQuote(
          createIdentityScoped(ownerUserId, {
            quote: res.quote,
            ownerUserId,
            payoutMethod: requestedMethod,
            requestedUsdCents,
            normalizedDestination: expectedNormalizedDest,
          })
        );
      } else {
        setSubmitError(res?.error || 'Failed to obtain authoritative withdrawal quote.');
      }
    } catch (err: unknown) {
      if (!trackerRef.current.isCurrent('quick-withdraw-quote', req.generation, req.expectedUserId)) {
        return;
      }
      setSubmitError(err instanceof Error ? err.message : 'Failed to generate withdrawal quote.');
    } finally {
      if (trackerRef.current.isCurrent('quick-withdraw-quote', req.generation, req.expectedUserId)) {
        singleFlightRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const handleConfirmWithdrawal = async () => {
    if (singleFlightRef.current || isSubmitting || !boundQuote || !currentUserId) return;
    setSubmitError(null);

    if (!isAuthoritativeWalletVerified || !authState || authState.isFrozen) {
      setScopedQuote(createIdentityScoped(currentUserId, null));
      setSubmitError(
        authState?.isFrozen
          ? `Your wallet is frozen ($${frozenUsd}). Withdrawals are blocked.`
          : 'Wallet verification expired or unavailable. Please verify wallet status and request a new quote.'
      );
      return;
    }

    if (boundQuote.ownerUserId !== currentUserId) {
      setScopedQuote(createIdentityScoped(currentUserId, null));
      setSubmitError('Quote ownership mismatch detected. Please request a fresh quote.');
      return;
    }

    const activeQ = boundQuote.quote;
    const currentEnteredCents = Math.round((parseFloat(amount) || 0) * 100);
    const currentNormalizedDest = normalizeDestinationValue(method, destinationAddress);
    const serverDest = activeQ.destinationAddress
      ? normalizeDestinationValue(method, activeQ.destinationAddress)
      : null;
    if (
      activeQ.payoutMethod !== boundQuote.payoutMethod ||
      boundQuote.payoutMethod !== method ||
      activeQ.requestedUsdCents !== boundQuote.requestedUsdCents ||
      boundQuote.requestedUsdCents !== currentEnteredCents ||
      (serverDest !== null && serverDest !== boundQuote.normalizedDestination) ||
      boundQuote.normalizedDestination !== currentNormalizedDest
    ) {
      setScopedQuote(createIdentityScoped(currentUserId, null));
      setSubmitError('Withdrawal quote parameters changed. Please request a fresh quote.');
      return;
    }

    if (activeQ.quoteExpiresAt && new Date(activeQ.quoteExpiresAt).getTime() <= Date.now()) {
      setScopedQuote(createIdentityScoped(currentUserId, null));
      setSubmitError('This withdrawal quote has expired. Please request a fresh quote.');
      return;
    }

    singleFlightRef.current = true;
    setIsSubmitting(true);
    const req = trackerRef.current.begin('quick-withdraw-confirm', currentUserId);
    try {
      const res = await confirmWithdrawalRequest(activeQ.id);
      if (!trackerRef.current.isCurrent('quick-withdraw-confirm', req.generation, req.expectedUserId)) {
        return;
      }
      if (res && res.success && res.request) {
        const ref = res.request.withdrawalRef;
        const reqUsd = res.request.requestedUsd;
        setScopedConfirmed(createIdentityScoped(req.expectedUserId, { ref, usd: reqUsd }));
        setScopedQuote(createIdentityScoped(req.expectedUserId, null));
        onSuccess(`Withdrawal #${ref} ($${reqUsd} USD) confirmed and queued for settlement.`);
      } else {
        setSubmitError('Withdrawal confirmation rejected by server.');
      }
    } catch (err: unknown) {
      if (!trackerRef.current.isCurrent('quick-withdraw-confirm', req.generation, req.expectedUserId)) {
        return;
      }
      setSubmitError(err instanceof Error ? err.message : 'Withdrawal confirmation failed.');
    } finally {
      if (trackerRef.current.isCurrent('quick-withdraw-confirm', req.generation, req.expectedUserId)) {
        singleFlightRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(5, 6, 10, 0.65)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      />

      <div
        style={{
          position: 'relative',
          width: '490px',
          maxWidth: '100%',
          background: 'linear-gradient(135deg, rgba(20, 21, 27, 0.85) 0%, rgba(30, 20, 45, 0.8) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(68, 14, 98, 0.35)',
          overflow: 'hidden',
          zIndex: 2001,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Wallet size={18} color="#D6A600" />
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#F4F4F5' }}>
              Withdraw Funds
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              background: 'none',
              border: 'none',
              color: '#A1A1AA',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {loadingOverview ? (
          <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: '#A1A1AA', fontSize: '0.88rem' }}>
            Verifying authoritative wallet balance and payout eligibility...
          </div>
        ) : loadError ? (
          <div style={{ padding: '1.75rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              role="alert"
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#FCA5A5',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{loadError}</span>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => void loadAuthoritativeOverview()}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  color: '#F4F4F5',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/withdraw');
                }}
                style={{
                  flex: 1,
                  padding: '0.65rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: '#D6A600',
                  color: '#0B0C10',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Open Full Withdrawal Portal
              </button>
            </div>
          </div>
        ) : confirmedInfo ? (
          <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center' }}>
            <CheckCircle2 size={48} color="#36C98F" style={{ margin: '0 auto 1rem' }} />
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.2rem', color: '#F4F4F5', fontWeight: 800 }}>
              Withdrawal Confirmed (#{confirmedInfo.ref})
            </h4>
            <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.85rem', color: '#A1A1AA' }}>
              ${confirmedInfo.usd} USD has been reserved from your available balance and queued for settlement.
            </p>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.6rem 1.4rem',
                borderRadius: '8px',
                backgroundColor: '#D6A600',
                color: '#0B0C10',
                border: 'none',
                fontSize: '0.85rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        ) : quote ? (
          <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#36C98F', fontSize: '0.85rem', fontWeight: 700 }}>
              <ShieldCheck size={16} />
              <span>Authoritative Quote Ready ({quote.withdrawalRef})</span>
            </div>

            {submitError && (
              <div
                role="alert"
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#FCA5A5',
                  fontSize: '0.82rem',
                }}
              >
                {submitError}
              </div>
            )}

            <div
              style={{
                padding: '1rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                fontSize: '0.84rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#A1A1AA' }}>Requested Amount:</span>
                <strong style={{ color: '#F4F4F5' }}>${quote.requestedUsd} USD</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#A1A1AA' }}>Platform Fee:</span>
                <strong style={{ color: '#F5B942' }}>-${quote.fixedFeeUsd} USD</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#A1A1AA' }}>Net Payout:</span>
                <strong style={{ color: '#36C98F' }}>
                  {quote.quotedNetPayoutAmount} {quote.quotedCurrency}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#A1A1AA' }}>Destination:</span>
                <span style={{ color: '#F4F4F5', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                  {quote.maskedDestinationAddress || quote.destinationAddress || destinationAddress}
                </span>
              </div>
              {quote.quoteExpiresAt && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#A1A1AA' }}>Quote Valid Until:</span>
                  <span style={{ color: '#A1A1AA', fontSize: '0.78rem' }}>
                    {new Date(quote.quoteExpiresAt).toLocaleTimeString()}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setScopedQuote(createIdentityScoped(currentUserId, null));
                  setSubmitError(null);
                }}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  color: '#A1A1AA',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                Edit Details
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmWithdrawal}
                style={{
                  flex: 1,
                  padding: '0.65rem 1.25rem',
                  borderRadius: '8px',
                  backgroundColor: '#36C98F',
                  color: '#0B0C10',
                  border: 'none',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting ? 'Confirming...' : 'Confirm Withdrawal'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRequestQuote} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
            {isFrozen && (
              <div
                role="alert"
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  color: '#FCD34D',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <Lock size={15} />
                <span>Wallet frozen (${frozenUsd} USD). Withdrawals are disabled.</span>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#FCA5A5',
                  fontSize: '0.82rem',
                }}
              >
                {submitError}
              </div>
            )}

            {/* Available Balance Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <span style={{ fontSize: '0.82rem', color: '#A1A1AA' }}>Available to Withdraw:</span>
              <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#D6A600' }} data-testid="quick-withdraw-available">
                ${availableUsd} USD
              </span>
            </div>

            {/* Method Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA', marginBottom: '6px' }}>
                Settlement Rail
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button
                  type="button"
                  disabled={isSubmitting || isFrozen || !isAuthoritativeWalletVerified}
                  onClick={() => handleMethodSwitch('USDT_BEP20')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '8px',
                    backgroundColor: method === 'USDT_BEP20' ? 'rgba(214, 166, 0, 0.16)' : 'rgba(255, 255, 255, 0.03)',
                    border: `1.5px solid ${method === 'USDT_BEP20' ? '#D6A600' : 'rgba(255, 255, 255, 0.08)'}`,
                    color: method === 'USDT_BEP20' ? '#D6A600' : '#A1A1AA',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: isSubmitting || isFrozen || !isAuthoritativeWalletVerified ? 'not-allowed' : 'pointer',
                  }}
                >
                  USDT (BEP-20)
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || isFrozen || !isAuthoritativeWalletVerified}
                  onClick={() => handleMethodSwitch('IRT_BANK')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '8px',
                    backgroundColor: method === 'IRT_BANK' ? 'rgba(214, 166, 0, 0.16)' : 'rgba(255, 255, 255, 0.03)',
                    border: `1.5px solid ${method === 'IRT_BANK' ? '#D6A600' : 'rgba(255, 255, 255, 0.08)'}`,
                    color: method === 'IRT_BANK' ? '#D6A600' : '#A1A1AA',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: isSubmitting || isFrozen || !isAuthoritativeWalletVerified ? 'not-allowed' : 'pointer',
                  }}
                >
                  IRT Bank (Shaba/Card)
                </button>
              </div>
            </div>

            {/* Amount Input with Authoritative Presets */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA' }}>
                  Amount ($ USD)
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[
                    { label: '25%', val: 0.25 },
                    { label: '50%', val: 0.5 },
                    { label: '100%', val: 1.0 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={isSubmitting || isFrozen || !isAuthoritativeWalletVerified || maxWithdrawableCents <= 0}
                      onClick={() => handlePreset(p.val)}
                      style={{
                        padding: '1px 6px',
                        fontSize: '0.68rem',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        color: '#A1A1AA',
                        cursor:
                          isSubmitting || isFrozen || !isAuthoritativeWalletVerified || maxWithdrawableCents <= 0
                            ? 'not-allowed'
                            : 'pointer',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="number"
                step="0.01"
                min="1"
                value={amount}
                disabled={isFrozen || isSubmitting || !isAuthoritativeWalletVerified}
                onChange={(e) => {
                  invalidatePendingQuote();
                  setAmount(e.target.value);
                  setSubmitError(null);
                }}
                placeholder="0.00"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#F4F4F5',
                  fontSize: '1rem',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Destination Address */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA', marginBottom: '6px' }}>
                {method === 'USDT_BEP20' ? 'BEP-20 Wallet Address' : 'Iranian IBAN (IR...) or 16-Digit Card'}
              </label>
              <input
                type="text"
                value={destinationAddress}
                disabled={isFrozen || isSubmitting || !isAuthoritativeWalletVerified}
                onChange={(e) => {
                  invalidatePendingQuote();
                  setDestinationAddress(e.target.value);
                  setSubmitError(null);
                }}
                placeholder={method === 'USDT_BEP20' ? '0x...' : 'IR000000000000000000000000'}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#F4F4F5',
                  fontSize: '0.82rem',
                  fontFamily: 'monospace',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {method === 'IRT_BANK' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA', marginBottom: '6px' }}>
                  Bank Account Holder Name (Optional)
                </label>
                <input
                  type="text"
                  value={accountHolder}
                  disabled={isFrozen || isSubmitting || !isAuthoritativeWalletVerified}
                  onChange={(e) => {
                    invalidatePendingQuote();
                    setAccountHolder(e.target.value);
                  }}
                  placeholder="Account holder full name"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.85rem',
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '8px',
                    color: '#F4F4F5',
                    fontSize: '0.82rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/withdraw');
                }}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  color: '#A1A1AA',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>Advanced View</span>
                <ArrowRight size={13} />
              </button>

              <button
                type="submit"
                disabled={isSubmitting || isFrozen || !isAuthoritativeWalletVerified}
                style={{
                  flex: 1,
                  padding: '0.65rem 1.25rem',
                  borderRadius: '8px',
                  backgroundColor: isFrozen || !isAuthoritativeWalletVerified ? 'rgba(255, 255, 255, 0.08)' : '#D6A600',
                  color: isFrozen || !isAuthoritativeWalletVerified ? '#71717A' : '#0B0C10',
                  border: 'none',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  cursor: isSubmitting || isFrozen || !isAuthoritativeWalletVerified ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting ? 'Requesting Quote...' : 'Get Official Quote'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
