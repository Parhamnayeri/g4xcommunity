import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck, Zap, Lock } from 'lucide-react';
import { RatesAndPoliciesData } from '../../../types/wallet';

export type NowPaymentsCurrency = 'USDTTRC20' | 'USDTBSC' | 'BTC' | 'ETH' | 'LTC' | 'TRX';

export interface CryptoFormData {
  payCurrency: NowPaymentsCurrency;
  amountUsd: string;
}

export const NOWPAYMENTS_ASSETS: Array<{
  id: NowPaymentsCurrency;
  label: string;
  network: string;
  tag?: string;
}> = [
  { id: 'USDTTRC20', label: 'USDT (TRC-20)', network: 'TRON Network (TRC-20)', tag: 'Recommended' },
  { id: 'USDTBSC', label: 'USDT (BEP-20)', network: 'BNB Smart Chain (BEP-20)', tag: 'Low Fee' },
  { id: 'BTC', label: 'Bitcoin (BTC)', network: 'Bitcoin Native (BTC)' },
  { id: 'ETH', label: 'Ethereum (ETH)', network: 'Ethereum (ERC-20)' },
  { id: 'LTC', label: 'Litecoin (LTC)', network: 'Litecoin Native (LTC)' },
  { id: 'TRX', label: 'TRON (TRX)', network: 'TRON Mainnet (TRX)' },
];

export function getNowPaymentsAssetInfo(payCurrency: NowPaymentsCurrency) {
  return NOWPAYMENTS_ASSETS.find((item) => item.id === payCurrency) || NOWPAYMENTS_ASSETS[0];
}

interface CryptoDepositFormProps {
  ratesAndPolicies: RatesAndPoliciesData;
  initialData: CryptoFormData;
  onBack: () => void;
  onContinue: (data: CryptoFormData) => void;
}

export const CryptoDepositForm: React.FC<CryptoDepositFormProps> = ({
  ratesAndPolicies,
  initialData,
  onBack,
  onContinue,
}) => {
  const [formData, setFormData] = useState<CryptoFormData>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isLive = ratesAndPolicies.cryptoLiveCollectionEnabled;
  const presets = [25, 50, 100, 250, 500];
  const selectedAsset = getNowPaymentsAssetInfo(formData.payCurrency);

  const handleValidate = () => {
    if (!isLive) return;
    const errs: Record<string, string> = {};
    const amt = parseFloat(formData.amountUsd);
    if (isNaN(amt) || amt < 1) {
      errs.amount = 'Deposit amount must be at least $1.00 USD.';
    }
    setErrors(errs);
    if (Object.keys(errs).length === 0) {
      onContinue(formData);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header + Live Gateway Status */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF', margin: '0 0 0.25rem 0' }}>
            2. Crypto Deposit via NOWPayments
          </h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#A7A0B8' }}>
            Generate an automated NOWPayments invoice for USDT, BTC, ETH, LTC, or TRX with automatic blockchain crediting.
          </p>
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: isLive ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
            border: `1px solid ${isLive ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
            color: isLive ? '#34D399' : '#FCA5A5',
            fontSize: '0.74rem',
            fontWeight: 800,
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: isLive ? '#10B981' : '#EF4444',
            }}
          />
          {isLive ? 'NOWPayments Active' : 'Gateway Inactive'}
        </span>
      </div>

      {!isLive ? (
        /* Fail-Closed Notice State (No fake/static deposit addresses when disabled) */
        <div
          style={{
            padding: '2.25rem 1.5rem',
            textAlign: 'center',
            borderRadius: '14px',
            backgroundColor: 'rgba(21, 17, 33, 0.75)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              backgroundColor: 'rgba(139, 92, 246, 0.18)',
              border: '1px solid rgba(167, 139, 250, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={24} color="#C4B5FD" />
          </div>

          <div style={{ maxWidth: '520px' }}>
            <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#FFFFFF', margin: '0 0 0.45rem 0' }}>
              NOWPayments Crypto Collection Temporarily Unavailable
            </h4>
            <p style={{ fontSize: '0.84rem', color: '#A7A0B8', lineHeight: 1.55, margin: 0 }}>
              Automated NOWPayments invoice creation is currently disabled by platform policy. Please use{' '}
              <strong style={{ color: '#FFFFFF' }}>Card to Card (IRT)</strong> or contact financial management.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Preset USD Amount Selector + Custom Amount */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.5rem' }}>
              Select Deposit Amount ($ USD) <span style={{ color: '#EF4444' }}>*</span>
            </label>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
              {presets.map((val) => {
                const isPresetActive = Number(formData.amountUsd) === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, amountUsd: String(val) }));
                      setErrors({});
                    }}
                    style={{
                      minWidth: '68px',
                      padding: '0.5rem 0.85rem',
                      borderRadius: '10px',
                      backgroundColor: isPresetActive ? 'rgba(245, 158, 11, 0.22)' : 'rgba(21, 17, 33, 0.8)',
                      border: isPresetActive ? '1.5px solid #F59E0B' : '1px solid rgba(255, 255, 255, 0.1)',
                      color: isPresetActive ? '#FCD34D' : '#A7A0B8',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    ${val}
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', maxWidth: '340px' }}>
              <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#D6A600', fontWeight: 800, fontSize: '1.1rem' }}>
                $
              </span>
              <input
                type="number"
                step="0.01"
                min="1"
                value={formData.amountUsd}
                onChange={(e) => setFormData((prev) => ({ ...prev, amountUsd: e.target.value }))}
                placeholder="Enter custom USD amount"
                style={{
                  width: '100%',
                  padding: '0.75rem 1rem 0.75rem 2.2rem',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(21, 17, 33, 0.8)',
                  border: `1.5px solid ${errors.amount ? '#EF4444' : 'rgba(255, 255, 255, 0.12)'}`,
                  color: '#FFFFFF',
                  fontSize: '1rem',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            {errors.amount && (
              <span style={{ fontSize: '0.75rem', color: '#EF4444', marginTop: '0.35rem', display: 'block' }}>
                {errors.amount}
              </span>
            )}
          </div>

          {/* Payment Currency / Network Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.5rem' }}>
              Payment Currency &amp; Settlement Network
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
              {NOWPAYMENTS_ASSETS.map((item) => {
                const isSelected = formData.payCurrency === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, payCurrency: item.id }))}
                    style={{
                      padding: '0.8rem 0.65rem',
                      borderRadius: '10px',
                      backgroundColor: isSelected ? 'rgba(139, 92, 246, 0.22)' : 'rgba(21, 17, 33, 0.8)',
                      border: isSelected ? '1.5px solid #8B5CF6' : '1px solid rgba(255, 255, 255, 0.08)',
                      color: isSelected ? '#FFFFFF' : '#A7A0B8',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div>{item.label}</div>
                    {item.tag && (
                      <span style={{ fontSize: '0.66rem', color: isSelected ? '#C4B5FD' : '#36C98F', fontWeight: 700 }}>
                        {item.tag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* NOWPayments Gateway Info Banner */}
          <div
            style={{
              borderRadius: '14px',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(139, 92, 246, 0.14) 100%)',
              border: '1.5px solid rgba(245, 158, 11, 0.35)',
              padding: '1.15rem 1.35rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#F5B942', fontWeight: 800, fontSize: '0.85rem' }}>
              <Zap size={16} />
              <span>Hosted Checkout via NOWPayments ({selectedAsset.network})</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#D4D4D8', lineHeight: 1.55 }}>
              In the next step, G4X will generate a dedicated NOWPayments invoice URL for{' '}
              <strong style={{ color: '#FFFFFF' }}>{selectedAsset.label}</strong>. No manual TXID entry is required — your
              wallet credits automatically once blockchain confirmation completes.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', color: '#34D399', fontWeight: 600 }}>
              <ShieldCheck size={14} />
              <span>Zero exposure of internal keys • Protected by IPN signature verification</span>
            </div>
          </div>
        </>
      )}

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
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Payment Method</span>
        </button>

        {isLive && (
          <button
            type="button"
            onClick={handleValidate}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.8rem 1.85rem',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '0.92rem',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(124, 58, 237, 0.45)',
            }}
          >
            <span>Continue to Review</span>
            <ArrowRight size={17} strokeWidth={2.5} />
          </button>
        )}
      </div>
    </div>
  );
};
