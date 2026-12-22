import React from 'react';
import { CreditCard, Bitcoin, ArrowRight } from 'lucide-react';

export type PaymentMethodId = 'card_to_card' | 'crypto';

export interface PaymentMethodOption {
  id: PaymentMethodId;
  name: string;
  description: string;
  badge?: string;
  badgeColor?: string;
  icon: React.ReactNode;
}

interface PaymentMethodSelectorProps {
  selectedMethod: PaymentMethodId | null;
  onSelectMethod: (method: PaymentMethodId) => void;
  onContinue: () => void;
}

export const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  selectedMethod,
  onSelectMethod,
  onContinue,
}) => {
  const methods: PaymentMethodOption[] = [
    {
      id: 'card_to_card',
      name: 'Card to Card (IRT)',
      description: 'Fast & Secure',
      badge: 'Popular',
      badgeColor: '#A78BFA',
      icon: (
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #3B82F6 0%, #06B6D4 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(6, 182, 212, 0.35)',
            flexShrink: 0,
          }}
        >
          <CreditCard size={20} color="#FFFFFF" />
        </div>
      ),
    },
    {
      id: 'crypto',
      name: 'Crypto (NOWPayments)',
      description: 'USDT / BTC / ETH via NOWPayments',
      badge: 'Instant Gateway',
      badgeColor: '#36C98F',
      icon: (
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)',
            flexShrink: 0,
          }}
        >
          <Bitcoin size={22} color="#FFFFFF" />
        </div>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Subheading */}
      <div>
        <h3
          style={{
            fontSize: '1.05rem',
            fontWeight: 800,
            color: '#FFFFFF',
            margin: '0 0 0.35rem 0',
          }}
        >
          1. Choose Payment Method
        </h3>
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#A7A0B8' }}>
          Select your preferred deposit rail to reveal its dedicated payment coordinates and instructions.
        </p>
      </div>

      {/* 2x2 Responsive Method Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '1rem',
        }}
        className="payment-method-grid"
      >
        {methods.map((method) => {
          const isSelected = selectedMethod === method.id;

          return (
            <div
              key={method.id}
              onClick={() => onSelectMethod(method.id)}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                padding: '1.25rem 1.4rem',
                borderRadius: '14px',
                backgroundColor: isSelected ? 'rgba(139, 92, 246, 0.12)' : 'rgba(21, 17, 33, 0.65)',
                border: isSelected ? '1.5px solid #8B5CF6' : '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: isSelected
                  ? '0 0 24px rgba(139, 92, 246, 0.35), inset 0 0 16px rgba(139, 92, 246, 0.12)'
                  : 'none',
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                userSelect: 'none',
              }}
              className="payment-method-card"
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.borderColor = 'rgba(139, 92, 246, 0.45)';
                  e.currentTarget.style.backgroundColor = 'rgba(25, 20, 38, 0.8)';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
                  e.currentTarget.style.backgroundColor = 'rgba(21, 17, 33, 0.65)';
                  e.currentTarget.style.transform = 'none';
                }
              }}
            >
              {/* Radio Indicator */}
              <div
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  border: isSelected ? '2px solid #8B5CF6' : '1.5px solid #52525B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSelected ? '#8B5CF6' : 'transparent',
                  transition: 'all 0.2s ease',
                  flexShrink: 0,
                }}
              >
                {isSelected && (
                  <div
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                )}
              </div>

              {/* Icon */}
              {method.icon}

              {/* Text Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: 800,
                      color: isSelected ? '#FFFFFF' : '#E4E4E7',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {method.name}
                  </span>

                  {method.badge && (
                    <span
                      style={{
                        padding: '0.15rem 0.5rem',
                        borderRadius: '999px',
                        backgroundColor: isSelected ? 'rgba(139, 92, 246, 0.3)' : 'rgba(255, 255, 255, 0.06)',
                        border: `1px solid ${isSelected ? 'rgba(167, 139, 250, 0.5)' : 'rgba(255, 255, 255, 0.1)'}`,
                        color: method.badgeColor || '#C4B5FD',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                      }}
                    >
                      {method.badge}
                    </span>
                  )}
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: '0.78rem',
                    color: isSelected ? '#C4B5FD' : '#A1A1AA',
                    fontWeight: 500,
                  }}
                >
                  {method.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Footer: Continue Button */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: '0.5rem',
          paddingTop: '1rem',
          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
        }}
      >
        <button
          type="button"
          onClick={onContinue}
          disabled={!selectedMethod}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.55rem',
            padding: '0.8rem 1.85rem',
            borderRadius: '12px',
            background: selectedMethod
              ? 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)'
              : 'rgba(255, 255, 255, 0.05)',
            color: selectedMethod ? '#FFFFFF' : '#71717A',
            border: 'none',
            fontSize: '0.92rem',
            fontWeight: 800,
            cursor: selectedMethod ? 'pointer' : 'not-allowed',
            boxShadow: selectedMethod ? '0 6px 20px rgba(124, 58, 237, 0.45)' : 'none',
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          onMouseEnter={(e) => {
            if (selectedMethod) {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 8px 26px rgba(139, 92, 246, 0.65)';
            }
          }}
          onMouseLeave={(e) => {
            if (selectedMethod) {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(124, 58, 237, 0.45)';
            }
          }}
        >
          <span>Continue</span>
          <ArrowRight size={17} strokeWidth={2.5} />
        </button>
      </div>

      <style>{`
        @media (max-width: 768px) {
          .payment-method-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};
