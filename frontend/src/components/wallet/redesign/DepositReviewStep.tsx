import React from 'react';
import { ArrowLeft, Check, ShieldCheck, CreditCard, Bitcoin, AlertCircle, Loader2, Zap } from 'lucide-react';
import { PaymentMethodId } from './PaymentMethodSelector';
import { CardToCardFormData } from './CardToCardDepositForm';
import { CryptoFormData, getNowPaymentsAssetInfo } from './CryptoDepositForm';

interface DepositReviewStepProps {
  method: PaymentMethodId;
  cardData: CardToCardFormData;
  cryptoData: CryptoFormData;
  isSubmitting: boolean;
  submitError: string | null;
  onBack: () => void;
  onConfirm: () => void;
}

export const DepositReviewStep: React.FC<DepositReviewStepProps> = ({
  method,
  cardData,
  cryptoData,
  isSubmitting,
  submitError,
  onBack,
  onConfirm,
}) => {
  const cryptoAssetInfo = getNowPaymentsAssetInfo(cryptoData.payCurrency);

  // Method metadata
  const getMethodInfo = () => {
    switch (method) {
      case 'card_to_card':
        return {
          title: 'Card to Card (IRT)',
          icon: <CreditCard size={18} color="#38BDF8" />,
          amountUsd: cardData.amountUsd,
          secondaryAmount: cardData.quote ? `${cardData.quote.totalIrtAmount.toLocaleString()} Toman` : 'Calculating...',
          detailLabel: 'Tracking Ref / Payer Card',
          detailVal: `#${cardData.evidenceRef} • Card *${cardData.senderCardLast4}`,
          receipt: cardData.receiptFileKey ? 'Uploaded & Verified' : 'Missing Server Upload',
          processingTime: '10–25 minutes (Fast Verification)',
        };
      case 'crypto': {
        const numericAmount = parseFloat(cryptoData.amountUsd || '0');
        const formattedAmount = isNaN(numericAmount) ? cryptoData.amountUsd : numericAmount.toFixed(2);
        return {
          title: `Crypto via NOWPayments (${cryptoAssetInfo.label})`,
          icon: <Bitcoin size={18} color="#F5B942" />,
          amountUsd: formattedAmount,
          secondaryAmount: `$${formattedAmount} USD (${cryptoData.payCurrency})`,
          detailLabel: 'Checkout Provider & Network',
          detailVal: `NOWPayments • ${cryptoAssetInfo.network}`,
          receipt: 'Automated IPN & Blockchain Confirmation',
          processingTime: '1–3 network confirmations (Automatic Credit)',
        };
      }
    }
  };

  const info = getMethodInfo();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF', margin: '0 0 0.25rem 0' }}>
          3. Review &amp; Confirm Deposit Request
        </h3>
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#A7A0B8' }}>
          Please double check your submission details before dispatching to the administrative verification queue.
        </p>
      </div>

      {/* Submission Error Banner */}
      {submitError && (
        <div
          style={{
            padding: '1rem 1.25rem',
            borderRadius: '12px',
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            border: '1.5px solid rgba(239, 68, 68, 0.4)',
            color: '#FCA5A5',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <AlertCircle size={18} color="#EF4444" style={{ flexShrink: 0 }} />
          <span>{submitError}</span>
        </div>
      )}

      {/* Review Card */}
      <div
        style={{
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(25, 20, 38, 0.85) 0%, rgba(21, 17, 33, 0.95) 100%)',
          border: '1.5px solid rgba(139, 92, 246, 0.35)',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
          overflow: 'hidden',
        }}
      >
        {/* Method Header Badge Row */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(139, 92, 246, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {info.icon}
            </div>
            <div>
              <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#FFFFFF', display: 'block' }}>
                {info.title}
              </span>
              <span style={{ fontSize: '0.72rem', color: '#A7A0B8' }}>Authoritative settlement gateway</span>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.72rem', color: '#A7A0B8', display: 'block' }}>Amount to Credit</span>
            <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#D6A600' }}>
              ${info.amountUsd} USD
            </span>
          </div>
        </div>

        {/* Details Table */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <span style={{ fontSize: '0.85rem', color: '#A7A0B8' }}>Calculated Total to Transfer:</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#FFFFFF' }}>{info.secondaryAmount}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <span style={{ fontSize: '0.85rem', color: '#A7A0B8' }}>{info.detailLabel}:</span>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF', fontFamily: 'monospace' }}>
              {info.detailVal}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <span style={{ fontSize: '0.85rem', color: '#A7A0B8' }}>Receipt Evidence:</span>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#10B981' }}>{info.receipt}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.85rem', color: '#A7A0B8' }}>Expected SLA:</span>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#C4B5FD' }}>{info.processingTime}</span>
          </div>
        </div>

        {/* Audit footer note */}
        <div
          style={{
            padding: '0.75rem 1.5rem',
            backgroundColor: 'rgba(0, 0, 0, 0.35)',
            borderTop: '1px solid rgba(255, 255, 255, 0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            color: '#71717A',
            fontSize: '0.75rem',
          }}
        >
          <ShieldCheck size={14} color="#10B981" />
          <span>Protected by G4X double-entry cryptographic financial ledger.</span>
        </div>
      </div>

      {/* Navigation Buttons */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '0.5rem',
          paddingTop: '1rem',
          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.4rem',
            borderRadius: '12px',
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            color: '#A7A0B8',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            fontSize: '0.88rem',
            fontWeight: 700,
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Edit</span>
        </button>

        <button
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.85rem 2rem',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
            color: '#FFFFFF',
            border: 'none',
            fontSize: '0.95rem',
            fontWeight: 900,
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            boxShadow: '0 6px 20px rgba(16, 185, 129, 0.45)',
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          onMouseEnter={(e) => {
            if (!isSubmitting) {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 8px 26px rgba(16, 185, 129, 0.65)';
            }
          }}
          onMouseLeave={(e) => {
            if (!isSubmitting) {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(16, 185, 129, 0.45)';
            }
          }}
        >
          {isSubmitting ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>{method === 'crypto' ? 'Generating NOWPayments Invoice...' : 'Submitting Request...'}</span>
            </>
          ) : method === 'crypto' ? (
            <>
              <Zap size={18} strokeWidth={2.4} />
              <span>Generate NOWPayments Invoice</span>
            </>
          ) : (
            <>
              <Check size={18} strokeWidth={2.8} />
              <span>Confirm &amp; Submit Deposit</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
