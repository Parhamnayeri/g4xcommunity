/** DepositWizard — Wallet Deposit Workflow (Card to Card IRT & NOWPayments) */
import React, { useState, useRef } from 'react';
import { CreditCard, Check } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { OfficialBankDetailsData, RatesAndPoliciesData } from '../../../types/wallet';
import {
  submitIrtDepositRequest,
  createWalletCryptoDepositIntent,
  cancelWalletDepositIntent,
} from '../../../services/wallet';
import { IdentityRequestTracker } from '../../../utils/userStateGuard';
import { PaymentMethodSelector, PaymentMethodId } from './PaymentMethodSelector';
import { CardToCardDepositForm, CardToCardFormData } from './CardToCardDepositForm';
import { CryptoDepositForm, CryptoFormData } from './CryptoDepositForm';
import { DepositReviewStep } from './DepositReviewStep';
import { DepositSuccessView, ActiveNowPaymentsInvoice } from './DepositSuccessView';

interface DepositWizardProps {
  bankDetails: OfficialBankDetailsData;
  ratesAndPolicies: RatesAndPoliciesData;
  userId?: string | null;
  onDepositSuccess: () => void;
}

const createInitialCardFormData = (): CardToCardFormData => ({
  amountUsd: '50',
  senderCardLast4: '',
  evidenceRef: '',
  paymentDate: new Date().toISOString().split('T')[0],
  adminNotes: '',
  receiptFileKey: null,
  receiptFileName: null,
  receiptPreview: null,
  quote: null,
});

const createInitialCryptoFormData = (): CryptoFormData => ({
  payCurrency: 'USDTTRC20',
  amountUsd: '50',
});

export const DepositWizard: React.FC<DepositWizardProps> = ({
  bankDetails,
  ratesAndPolicies,
  userId = null,
  onDepositSuccess,
}) => {
  const { user, status } = useAuth();
  const effectiveUserId = userId ?? (status === 'authenticated' ? user?.discordId ?? null : null);

  const trackerRef = useRef(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== effectiveUserId) {
    trackerRef.current.setActiveUser(effectiveUserId);
  }

  // Stepper state: 1 = Payment Method, 2 = Details, 3 = Confirm, 4 = Success
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId | null>('card_to_card');

  const [cardFormData, setCardFormData] = useState<CardToCardFormData>(createInitialCardFormData);
  const [cryptoFormData, setCryptoFormData] = useState<CryptoFormData>(createInitialCryptoFormData);

  // Submission & NOWPayments invoice state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastRefId, setLastRefId] = useState<string>('');
  const [activeCryptoInvoice, setActiveCryptoInvoice] = useState<ActiveNowPaymentsInvoice | null>(null);
  const [cancellingInvoice, setCancellingInvoice] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const singleFlightRef = React.useRef(false);

  // Reset all pending wizard form/quote/invoice state on account switch or logout
  React.useEffect(() => {
    trackerRef.current.setActiveUser(effectiveUserId);
    singleFlightRef.current = false;
    setCurrentStep(1);
    setSelectedMethod('card_to_card');
    setCardFormData(createInitialCardFormData());
    setCryptoFormData(createInitialCryptoFormData());
    setIsSubmitting(false);
    setSubmitError(null);
    setLastRefId('');
    setActiveCryptoInvoice(null);
    setCancellingInvoice(false);
    setCancelError(null);
    return () => {
      trackerRef.current.invalidateAll();
    };
  }, [effectiveUserId]);

  // Handle final submission in Step 3
  const handleConfirmSubmit = async () => {
    if (singleFlightRef.current || isSubmitting || !effectiveUserId) return;
    setSubmitError(null);
    setCancelError(null);

    if (selectedMethod === 'card_to_card') {
      if (!bankDetails?.isConfigured || !bankDetails?.cardNumber) {
        setSubmitError('Official destination bank card is not configured. Submission blocked.');
        return;
      }
      const quote = cardFormData.quote;
      if (!quote || !quote.quoteHash || !quote.adminUsdIrtRate || !quote.totalIrtAmount) {
        setSubmitError('An authoritative IRT quote is required. Return to Step 2 and refresh quote.');
        return;
      }
      if (!quote.quoteExpiresAt || new Date(quote.quoteExpiresAt).getTime() <= Date.now()) {
        setSubmitError('Your IRT quote has expired. Go back to Step 2 to generate a fresh quote.');
        return;
      }
      if (!cardFormData.receiptFileKey) {
        setSubmitError('A verified server-uploaded receipt is required.');
        return;
      }
    }

    const req = trackerRef.current.begin('deposit-submit', effectiveUserId);
    singleFlightRef.current = true;
    setIsSubmitting(true);

    try {
      if (selectedMethod === 'card_to_card') {
        const quote = cardFormData.quote!;
        const targetCents = Math.round(parseFloat(cardFormData.amountUsd) * 100);
        const payload = {
          targetUsdCents: targetCents,
          evidenceRef: cardFormData.evidenceRef,
          payerIdentifier: `Card *${cardFormData.senderCardLast4}`,
          senderCardLast4: cardFormData.senderCardLast4,
          receiptFileKey: cardFormData.receiptFileKey || undefined,
          paymentDate: cardFormData.paymentDate,
          adminNotes: cardFormData.adminNotes,
          expectedExchangeRate: quote.adminUsdIrtRate,
          expectedTotalIrt: quote.totalIrtAmount,
          quoteExpiresAt: quote.quoteExpiresAt,
          quoteHash: quote.quoteHash,
        };

        const res = await submitIrtDepositRequest(payload);
        if (!trackerRef.current.isCurrent('deposit-submit', req.generation, req.expectedUserId)) {
          return;
        }
        setActiveCryptoInvoice(null);
        if (res && res.success && res.fundingRequest?.fundingRef) {
          setLastRefId(res.fundingRequest.fundingRef);
          setCurrentStep(4);
          onDepositSuccess();
        } else {
          setSubmitError(res?.message || res?.error || 'Failed to submit Card to Card deposit request.');
        }
      } else if (selectedMethod === 'crypto') {
        if (!ratesAndPolicies?.cryptoLiveCollectionEnabled) {
          setSubmitError('NOWPayments live crypto deposits are currently disabled.');
          return;
        }
        const parsedAmount = parseFloat(cryptoFormData.amountUsd);
        const res = await createWalletCryptoDepositIntent(parsedAmount, cryptoFormData.payCurrency);
        if (!trackerRef.current.isCurrent('deposit-submit', req.generation, req.expectedUserId)) {
          return;
        }
        const invoiceUrl = res.invoiceUrl || res.deposit?.invoiceUrl;
        if (res.success && invoiceUrl && res.deposit) {
          setActiveCryptoInvoice({
            id: res.deposit.id,
            intentRef: res.deposit.intentRef,
            amountUsd: res.deposit.amountUsd,
            payCurrency: res.deposit.payCurrency,
            invoiceUrl,
            status: res.deposit.status,
          });
          setLastRefId(res.deposit.intentRef);
          setCurrentStep(4);
          onDepositSuccess();
        } else {
          setSubmitError(res.message || res.error || 'Failed to generate NOWPayments crypto invoice.');
        }
      }
    } catch (err: unknown) {
      if (!trackerRef.current.isCurrent('deposit-submit', req.generation, req.expectedUserId)) {
        return;
      }
      setSubmitError(err instanceof Error ? err.message : 'Error communicating with financial settlement service.');
    } finally {
      if (trackerRef.current.isCurrent('deposit-submit', req.generation, req.expectedUserId)) {
        singleFlightRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const handleCancelCryptoInvoice = async () => {
    if (!activeCryptoInvoice || singleFlightRef.current || !effectiveUserId) return;
    const req = trackerRef.current.begin('deposit-cancel-invoice', effectiveUserId);
    singleFlightRef.current = true;
    setCancellingInvoice(true);
    setCancelError(null);
    try {
      await cancelWalletDepositIntent(activeCryptoInvoice.id);
      if (!trackerRef.current.isCurrent('deposit-cancel-invoice', req.generation, req.expectedUserId)) {
        return;
      }
      setActiveCryptoInvoice(null);
      setCurrentStep(1);
      onDepositSuccess();
    } catch (err: unknown) {
      if (!trackerRef.current.isCurrent('deposit-cancel-invoice', req.generation, req.expectedUserId)) {
        return;
      }
      setCancelError(err instanceof Error ? err.message : 'Failed to cancel NOWPayments invoice.');
    } finally {
      if (trackerRef.current.isCurrent('deposit-cancel-invoice', req.generation, req.expectedUserId)) {
        singleFlightRef.current = false;
        setCancellingInvoice(false);
      }
    }
  };

  const handleReset = () => {
    setCurrentStep(1);
    setSubmitError(null);
    setCancelError(null);
    setLastRefId('');
    setActiveCryptoInvoice(null);
    setCardFormData((prev) => ({
      ...prev,
      evidenceRef: '',
      receiptFileKey: null,
      receiptPreview: null,
      receiptFileName: null,
    }));
  };

  const getSubmittedAmount = () => {
    if (selectedMethod === 'card_to_card') return cardFormData.amountUsd;
    if (selectedMethod === 'crypto') return cryptoFormData.amountUsd;
    return '0.00';
  };

  return (
    <section
      id="deposit-funds-section"
      style={{
        borderRadius: '18px',
        background: 'linear-gradient(135deg, rgba(25, 20, 38, 0.75) 0%, rgba(21, 17, 33, 0.85) 100%)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
        overflow: 'hidden',
      }}
    >
      {/* ─── Deposit Header & Stepper Row ───────────────────────────────── */}
      <div
        style={{
          padding: '1.5rem 2rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1.25rem',
        }}
      >
        {/* Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.3) 0%, rgba(91, 33, 182, 0.4) 100%)',
              border: '1px solid rgba(167, 139, 250, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CreditCard size={20} color="#C4B5FD" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              Deposit Funds
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#A7A0B8', margin: 0 }}>
              Follow the steps to add funds to your wallet
            </p>
          </div>
        </div>

        {/* Visual Stepper */}
        {currentStep <= 3 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }} className="deposit-stepper">
            {/* Step 1 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  backgroundColor: currentStep >= 1 ? '#8B5CF6' : 'rgba(255, 255, 255, 0.08)',
                  color: '#FFFFFF',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: currentStep === 1 ? '0 0 12px rgba(139, 92, 246, 0.6)' : 'none',
                }}
              >
                {currentStep > 1 ? <Check size={14} strokeWidth={3} /> : '1'}
              </div>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: currentStep === 1 ? 800 : 600,
                  color: currentStep === 1 ? '#FFFFFF' : '#A7A0B8',
                }}
              >
                Payment Method
              </span>
            </div>

            {/* Line 1 */}
            <div
              style={{
                width: '32px',
                height: '2px',
                backgroundColor: currentStep >= 2 ? '#8B5CF6' : 'rgba(255, 255, 255, 0.1)',
                margin: '0 0.25rem',
              }}
            />

            {/* Step 2 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  backgroundColor: currentStep >= 2 ? '#8B5CF6' : 'rgba(255, 255, 255, 0.08)',
                  color: currentStep >= 2 ? '#FFFFFF' : '#71717A',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: currentStep === 2 ? '0 0 12px rgba(139, 92, 246, 0.6)' : 'none',
                }}
              >
                {currentStep > 2 ? <Check size={14} strokeWidth={3} /> : '2'}
              </div>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: currentStep === 2 ? 800 : 600,
                  color: currentStep === 2 ? '#FFFFFF' : '#A7A0B8',
                }}
              >
                Details
              </span>
            </div>

            {/* Line 2 */}
            <div
              style={{
                width: '32px',
                height: '2px',
                backgroundColor: currentStep >= 3 ? '#8B5CF6' : 'rgba(255, 255, 255, 0.1)',
                margin: '0 0.25rem',
              }}
            />

            {/* Step 3 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  backgroundColor: currentStep === 3 ? '#8B5CF6' : 'rgba(255, 255, 255, 0.08)',
                  color: currentStep === 3 ? '#FFFFFF' : '#71717A',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: currentStep === 3 ? '0 0 12px rgba(139, 92, 246, 0.6)' : 'none',
                }}
              >
                3
              </div>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: currentStep === 3 ? 800 : 600,
                  color: currentStep === 3 ? '#FFFFFF' : '#A7A0B8',
                }}
              >
                Confirm
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ─── Wizard Body: Dynamic Step Content ────────────────────────────── */}
      <div style={{ padding: '2rem' }}>
        {/* STEP 1: Choose Payment Method */}
        {currentStep === 1 && (
          <PaymentMethodSelector
            selectedMethod={selectedMethod}
            onSelectMethod={(method) => setSelectedMethod(method)}
            onContinue={() => {
              if (selectedMethod) setCurrentStep(2);
            }}
          />
        )}

        {/* STEP 2: Enter Payment Details (Dynamic Form) */}
        {currentStep === 2 && selectedMethod === 'card_to_card' && (
          <CardToCardDepositForm
            key={effectiveUserId || 'anon'}
            userId={effectiveUserId}
            bankDetails={bankDetails}
            ratesAndPolicies={ratesAndPolicies}
            initialData={cardFormData}
            onBack={() => setCurrentStep(1)}
            onContinue={(data) => {
              setCardFormData(data);
              setCurrentStep(3);
            }}
          />
        )}

        {currentStep === 2 && selectedMethod === 'crypto' && (
          <CryptoDepositForm
            key={effectiveUserId || 'anon'}
            ratesAndPolicies={ratesAndPolicies}
            initialData={cryptoFormData}
            onBack={() => setCurrentStep(1)}
            onContinue={(data) => {
              setCryptoFormData(data);
              setCurrentStep(3);
            }}
          />
        )}

        {/* STEP 3: Review and Confirm */}
        {currentStep === 3 && selectedMethod && (
          <DepositReviewStep
            method={selectedMethod}
            cardData={cardFormData}
            cryptoData={cryptoFormData}
            isSubmitting={isSubmitting}
            submitError={submitError}
            onBack={() => setCurrentStep(2)}
            onConfirm={handleConfirmSubmit}
          />
        )}

        {/* STEP 4: Success View */}
        {currentStep === 4 && (
          <DepositSuccessView
            referenceId={lastRefId}
            amountUsd={getSubmittedAmount()}
            cryptoInvoice={activeCryptoInvoice}
            cancellingInvoice={cancellingInvoice}
            cancelError={cancelError}
            onCancelInvoice={activeCryptoInvoice ? handleCancelCryptoInvoice : undefined}
            onReset={handleReset}
            onViewHistory={() => {
              const el = document.getElementById('transaction-history-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          />
        )}
      </div>

      <style>{`
        @media (max-width: 640px) {
          .deposit-stepper {
            width: 100% !important;
            justify-content: space-between !important;
          }
          .deposit-stepper span {
            display: none !important;
          }
        }
      `}</style>
    </section>
  );
};
