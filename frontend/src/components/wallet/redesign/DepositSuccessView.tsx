import React from 'react';
import { CheckCircle2, ArrowRight, RotateCcw, ExternalLink, XCircle, Zap } from 'lucide-react';

export interface ActiveNowPaymentsInvoice {
  id: number;
  intentRef: string;
  amountUsd: number;
  payCurrency: string;
  invoiceUrl: string;
  status: string;
}

interface DepositSuccessViewProps {
  referenceId: string;
  amountUsd: string;
  cryptoInvoice?: ActiveNowPaymentsInvoice | null;
  cancellingInvoice?: boolean;
  cancelError?: string | null;
  onCancelInvoice?: () => void;
  onReset: () => void;
  onViewHistory: () => void;
}

export const DepositSuccessView: React.FC<DepositSuccessViewProps> = ({
  referenceId,
  amountUsd,
  cryptoInvoice,
  cancellingInvoice = false,
  cancelError = null,
  onCancelInvoice,
  onReset,
  onViewHistory,
}) => {
  if (cryptoInvoice) {
    return (
      <div
        style={{
          padding: '2.5rem 1.75rem',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: '72px',
            height: '72px',
            borderRadius: '50%',
            backgroundColor: 'rgba(245, 158, 11, 0.16)',
            border: '2px solid #F59E0B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 32px rgba(245, 158, 11, 0.35)',
            marginBottom: '1.25rem',
          }}
        >
          <Zap size={36} color="#F5B942" />
        </div>

        <h3
          style={{
            fontSize: '1.45rem',
            fontWeight: 900,
            color: '#FFFFFF',
            margin: '0 0 0.5rem 0',
            letterSpacing: '-0.02em',
          }}
        >
          NOWPayments Invoice Generated!
        </h3>

        <p
          style={{
            maxWidth: '520px',
            margin: '0 auto 1.25rem',
            fontSize: '0.88rem',
            color: '#A7A0B8',
            lineHeight: 1.6,
          }}
        >
          Invoice <strong style={{ color: '#FFFFFF', fontFamily: 'monospace' }}>#{cryptoInvoice.intentRef}</strong> for{' '}
          <strong style={{ color: '#D6A600' }}>${cryptoInvoice.amountUsd.toFixed(2)} USD</strong> ({cryptoInvoice.payCurrency}) is ready.
          Open the secure NOWPayments portal below to complete your transfer — your wallet credits automatically once confirmed on-chain.
        </p>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.4rem 0.95rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(245, 185, 66, 0.12)',
            border: '1px solid rgba(245, 185, 66, 0.35)',
            color: '#F5B942',
            fontSize: '0.8rem',
            fontWeight: 800,
            marginBottom: '1.5rem',
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#F5B942' }} />
          <span>Status: Waiting for Payment (NOWPayments)</span>
        </div>

        {cancelError && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.65rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#FCA5A5',
              fontSize: '0.82rem',
            }}
          >
            {cancelError}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <a
            href={cryptoInvoice.invoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.8rem 1.75rem',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
              color: '#0B0C10',
              fontSize: '0.9rem',
              fontWeight: 900,
              textDecoration: 'none',
              boxShadow: '0 6px 20px rgba(245, 158, 11, 0.4)',
            }}
          >
            <span>Pay via NOWPayments Portal</span>
            <ExternalLink size={16} />
          </a>

          {onCancelInvoice && (
            <button
              type="button"
              onClick={onCancelInvoice}
              disabled={cancellingInvoice}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.8rem 1.35rem',
                borderRadius: '12px',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                color: '#FCA5A5',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: cancellingInvoice ? 'not-allowed' : 'pointer',
              }}
            >
              <XCircle size={16} />
              <span>{cancellingInvoice ? 'Cancelling...' : 'Cancel Invoice'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.8rem 1.35rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              fontSize: '0.86rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={16} />
            <span>Create Another Deposit</span>
          </button>

          <button
            type="button"
            onClick={onViewHistory}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.8rem 1.5rem',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '0.86rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(139, 92, 246, 0.4)',
            }}
          >
            <span>View in Transaction History</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '3rem 2rem',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Animated glowing check circle */}
      <div
        style={{
          width: '72px',
          height: '72px',
          borderRadius: '50%',
          backgroundColor: 'rgba(16, 185, 129, 0.15)',
          border: '2px solid #10B981',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 32px rgba(16, 185, 129, 0.4)',
          marginBottom: '1.25rem',
        }}
      >
        <CheckCircle2 size={40} color="#10B981" />
      </div>

      <h3
        style={{
          fontSize: '1.5rem',
          fontWeight: 900,
          color: '#FFFFFF',
          margin: '0 0 0.5rem 0',
          letterSpacing: '-0.02em',
        }}
      >
        Deposit Request Submitted!
      </h3>

      <p
        style={{
          maxWidth: '480px',
          margin: '0 auto 1.5rem',
          fontSize: '0.88rem',
          color: '#A7A0B8',
          lineHeight: 1.6,
        }}
      >
        Your deposit for <strong style={{ color: '#D6A600' }}>${amountUsd} USD</strong> has been registered under reference{' '}
        <strong style={{ color: '#FFFFFF', fontFamily: 'monospace' }}>{referenceId}</strong>. It is now queued for verification.
      </p>

      {/* Status Pill */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.4rem 0.9rem',
          borderRadius: '999px',
          backgroundColor: 'rgba(245, 185, 66, 0.12)',
          border: '1px solid rgba(245, 185, 66, 0.35)',
          color: '#F5B942',
          fontSize: '0.8rem',
          fontWeight: 800,
          marginBottom: '2rem',
        }}
      >
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#F5B942' }} />
        <span>Status: Pending Review (در انتظار تایید حسابداری)</span>
      </div>

      {/* Buttons */}
      <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          type="button"
          onClick={onReset}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.4rem',
            borderRadius: '12px',
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
            color: '#FFFFFF',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            fontSize: '0.88rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <RotateCcw size={16} />
          <span>Make Another Deposit</span>
        </button>

        <button
          type="button"
          onClick={onViewHistory}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.6rem',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
            color: '#FFFFFF',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(139, 92, 246, 0.4)',
          }}
        >
          <span>View in Transaction History</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
