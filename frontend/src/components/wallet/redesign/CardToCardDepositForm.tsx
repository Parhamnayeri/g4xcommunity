import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Copy, Check, UploadCloud, FileText, X } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { OfficialBankDetailsData, RatesAndPoliciesData, IrtQuoteData } from '../../../types/wallet';
import { fetchIrtQuote, uploadReceiptFile } from '../../../services/wallet';
import { IdentityRequestTracker } from '../../../utils/userStateGuard';

export interface CardToCardFormData {
  amountUsd: string;
  senderCardLast4: string;
  evidenceRef: string;
  paymentDate: string;
  adminNotes: string;
  receiptFileKey: string | null;
  receiptFileName: string | null;
  receiptPreview: string | null;
  quote: IrtQuoteData | null;
}

interface CardToCardDepositFormProps {
  userId?: string | null;
  bankDetails: OfficialBankDetailsData;
  ratesAndPolicies: RatesAndPoliciesData;
  initialData: CardToCardFormData;
  onBack: () => void;
  onContinue: (data: CardToCardFormData) => void;
}

export const CardToCardDepositForm: React.FC<CardToCardDepositFormProps> = ({
  userId,
  bankDetails,
  ratesAndPolicies: _ratesAndPolicies,
  initialData,
  onBack,
  onContinue,
}) => {
  const { user, status } = useAuth();
  const currentUserId = userId !== undefined ? userId : status === 'authenticated' ? user?.discordId ?? null : null;

  const trackerRef = useRef(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== currentUserId) {
    trackerRef.current.setActiveUser(currentUserId);
  }

  const [formData, setFormData] = useState<CardToCardFormData>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [copiedCard, setCopiedCard] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Quick preset USD buttons
  const presets = ['25', '50', '100', '250', '500', '1000'];

  const isBankConfigured = Boolean(bankDetails?.isConfigured && bankDetails?.cardNumber?.trim());

  useEffect(() => {
    trackerRef.current.setActiveUser(currentUserId);
    setFormData(initialData);
    setErrors({});
    setUploadingReceipt(false);
    setLoadingQuote(false);
    setQuoteError(null);
    return () => {
      trackerRef.current.invalidateAll();
    };
  }, [currentUserId]);

  const requestAuthoritativeQuote = React.useCallback(
    async (usdStr: string) => {
      if (!currentUserId) {
        trackerRef.current.invalidate('card-quote');
        setLoadingQuote(false);
        setQuoteError(null);
        setFormData((prev) => ({ ...prev, quote: null }));
        return;
      }

      const parsedUsd = parseFloat(usdStr);
      if (isNaN(parsedUsd) || parsedUsd <= 0) {
        trackerRef.current.invalidate('card-quote');
        setLoadingQuote(false);
        setQuoteError(null);
        setFormData((prev) => ({ ...prev, quote: null }));
        return;
      }

      const req = trackerRef.current.begin('card-quote', currentUserId);
      setLoadingQuote(true);
      setQuoteError(null);
      const cents = Math.round(parsedUsd * 100);
      try {
        const res = await fetchIrtQuote({ amountCents: cents, signal: req.signal });
        if (!trackerRef.current.isCurrent('card-quote', req.generation, req.expectedUserId)) return;
        if (res && res.success && res.quote && res.quote.quoteHash) {
          setFormData((prev) => ({ ...prev, quote: res.quote }));
          setQuoteError(null);
        } else {
          setFormData((prev) => ({ ...prev, quote: null }));
          setQuoteError(res?.error || 'Unable to obtain an authoritative IRT quote.');
        }
      } catch (err: unknown) {
        if (
          (err instanceof Error && err.name === 'AbortError') ||
          !trackerRef.current.isCurrent('card-quote', req.generation, req.expectedUserId)
        ) {
          return;
        }
        setFormData((prev) => ({ ...prev, quote: null }));
        setQuoteError(
          err instanceof Error ? err.message : 'Authoritative IRT quote service is unavailable.'
        );
      } finally {
        if (trackerRef.current.isCurrent('card-quote', req.generation, req.expectedUserId)) {
          setLoadingQuote(false);
        }
      }
    },
    [currentUserId]
  );

  // Calculate live authoritative exchange quote
  useEffect(() => {
    const timer = setTimeout(() => {
      void requestAuthoritativeQuote(formData.amountUsd);
    }, 300);

    return () => {
      clearTimeout(timer);
      trackerRef.current.invalidate('card-quote');
    };
  }, [formData.amountUsd, requestAuthoritativeQuote]);

  // Handle card copy (only when bank details are authoritatively configured)
  const handleCopyCard = () => {
    if (!isBankConfigured || !bankDetails?.cardNumber) return;
    navigator.clipboard.writeText(bankDetails.cardNumber.replace(/[^0-9]/g, ''));
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2500);
  };

  // Handle receipt image upload (fail-closed: never accept a synthetic local receipt key)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUserId) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, receipt: 'Receipt file exceeds maximum 5MB size limit.' }));
      return;
    }

    const uploadReq = trackerRef.current.begin('card-receipt-upload', currentUserId);
    const reader = new FileReader();
    reader.onload = async () => {
      if (!trackerRef.current.isCurrent('card-receipt-upload', uploadReq.generation, uploadReq.expectedUserId)) {
        return;
      }
      const base64 = reader.result as string;
      setFormData((prev) => ({
        ...prev,
        receiptPreview: base64,
        receiptFileName: file.name,
        receiptFileKey: null,
      }));

      setUploadingReceipt(true);
      try {
        const res = await uploadReceiptFile(base64, file.name);
        if (!trackerRef.current.isCurrent('card-receipt-upload', uploadReq.generation, uploadReq.expectedUserId)) {
          return;
        }
        if (res.success && res.fileKey) {
          setFormData((prev) => ({ ...prev, receiptFileKey: res.fileKey }));
          setErrors((prev) => ({ ...prev, receipt: '' }));
        } else {
          setFormData((prev) => ({ ...prev, receiptFileKey: null }));
          setErrors((prev) => ({
            ...prev,
            receipt: res.error || 'Receipt upload failed on server. Please retry.',
          }));
        }
      } catch (err: unknown) {
        if (!trackerRef.current.isCurrent('card-receipt-upload', uploadReq.generation, uploadReq.expectedUserId)) {
          return;
        }
        setFormData((prev) => ({ ...prev, receiptFileKey: null }));
        setErrors((prev) => ({
          ...prev,
          receipt: err instanceof Error ? err.message : 'Receipt upload failed. Please try again.',
        }));
      } finally {
        if (trackerRef.current.isCurrent('card-receipt-upload', uploadReq.generation, uploadReq.expectedUserId)) {
          setUploadingReceipt(false);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const removeReceipt = () => {
    setFormData((prev) => ({
      ...prev,
      receiptPreview: null,
      receiptFileName: null,
      receiptFileKey: null,
    }));
  };

  const isQuoteExpired = Boolean(
    formData.quote?.quoteExpiresAt &&
      new Date(formData.quote.quoteExpiresAt).getTime() <= Date.now()
  );

  // Validation before review step
  const handleValidateAndContinue = () => {
    const newErrors: Record<string, string> = {};

    if (!isBankConfigured) {
      newErrors.bank = 'Official destination card details are not configured by Management. Card-to-Card deposits are temporarily unavailable.';
    }

    const amount = parseFloat(formData.amountUsd);
    if (isNaN(amount) || amount < 10) {
      newErrors.amount = 'Minimum deposit amount is $10.00 USD.';
    }

    if (loadingQuote) {
      newErrors.quote = 'Waiting for authoritative IRT quote calculation...';
    } else if (!formData.quote || !formData.quote.quoteHash) {
      newErrors.quote = quoteError || 'A valid authoritative IRT quote is required before continuing.';
    } else if (isQuoteExpired) {
      newErrors.quote = 'Your IRT exchange quote has expired. Please refresh the quote before continuing.';
    }

    if (!formData.senderCardLast4 || formData.senderCardLast4.trim().length !== 4) {
      newErrors.senderCardLast4 = 'Please enter exactly the last 4 digits of your paying card.';
    }

    if (!formData.evidenceRef || formData.evidenceRef.trim().length < 4) {
      newErrors.evidenceRef = 'Please enter the bank tracking reference number (شماره پیگیری).';
    }

    if (uploadingReceipt) {
      newErrors.receipt = 'Receipt upload is still in progress. Please wait.';
    } else if (!formData.receiptFileKey) {
      newErrors.receipt =
        errors.receipt || 'Please upload a verified bank payment receipt screenshot or PDF receipt.';
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length === 0) {
      onContinue(formData);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Step Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF', margin: '0 0 0.25rem 0' }}>
            2. Card to Card (IRT) Details
          </h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#A7A0B8' }}>
            Transfer the exact Toman equivalent to the G4X official card, then enter payment proof below.
          </p>
        </div>
      </div>

      {/* ─── Official G4X Destination Card Box (Authoritative Only) ──────── */}
      {isBankConfigured ? (
        <div
          style={{
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(139, 92, 246, 0.15) 100%)',
            border: '1.5px solid rgba(139, 92, 246, 0.35)',
            padding: '1.25rem 1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <span style={{ fontSize: '0.72rem', color: '#C4B5FD', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Official Destination Card ({bankDetails.bankName || 'Official Bank Account'})
              </span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#FFFFFF', letterSpacing: '0.06em', fontFamily: 'monospace', margin: '0.2rem 0' }}>
                {bankDetails.cardNumber}
              </div>
              <span style={{ fontSize: '0.8rem', color: '#A7A0B8', fontWeight: 600 }}>
                {bankDetails.accountHolder || 'G4X Community Official Treasury'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyCard}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.6rem 1.1rem',
                borderRadius: '999px',
                backgroundColor: copiedCard ? '#10B981' : 'rgba(255, 255, 255, 0.08)',
                color: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {copiedCard ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedCard ? 'Copied Card!' : 'Copy Card Number'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          role="alert"
          style={{
            borderRadius: '14px',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1.5px solid rgba(239, 68, 68, 0.4)',
            padding: '1.15rem 1.35rem',
            color: '#FCA5A5',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          {errors.bank ||
            'Official G4X destination bank card details are not currently configured. Card-to-Card IRT deposits cannot be submitted right now.'}
        </div>
      )}

      {/* ─── Form Inputs Grid ─────────────────────────────────────────────── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1.25rem',
        }}
        className="deposit-form-grid"
      >
        {/* Field 1: Deposit Amount ($ USD) with Presets */}
        <div style={{ gridColumn: 'span 2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF' }}>
              Deposit Amount ($ USD) <span style={{ color: '#EF4444' }}>*</span>
            </label>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, amountUsd: p }))}
                  style={{
                    padding: '0.2rem 0.55rem',
                    borderRadius: '6px',
                    backgroundColor: formData.amountUsd === p ? '#8B5CF6' : 'rgba(255, 255, 255, 0.06)',
                    color: formData.amountUsd === p ? '#FFFFFF' : '#A7A0B8',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  ${p}
                </button>
              ))}
            </div>
          </div>

          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#D6A600', fontWeight: 800, fontSize: '1.1rem' }}>
              $
            </span>
            <input
              type="number"
              min="10"
              step="1"
              value={formData.amountUsd}
              onChange={(e) => setFormData((prev) => ({ ...prev, amountUsd: e.target.value }))}
              placeholder="e.g. 50"
              style={{
                width: '100%',
                padding: '0.8rem 1rem 0.8rem 2.2rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(21, 17, 33, 0.8)',
                border: `1.5px solid ${errors.amount ? '#EF4444' : 'rgba(255, 255, 255, 0.12)'}`,
                color: '#FFFFFF',
                fontSize: '1.05rem',
                fontWeight: 700,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          {errors.amount && <span style={{ fontSize: '0.75rem', color: '#EF4444', marginTop: '0.25rem', display: 'block' }}>{errors.amount}</span>}

          {/* Authoritative Quote Breakdown / Unavailable / Expired States */}
          {loadingQuote ? (
            <div
              style={{
                marginTop: '0.65rem',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(139, 92, 246, 0.08)',
                border: '1px solid rgba(139, 92, 246, 0.25)',
                color: '#C4B5FD',
                fontSize: '0.8rem',
              }}
            >
              Fetching authoritative IRT quote from server...
            </div>
          ) : formData.quote && !isQuoteExpired ? (
            <div
              style={{
                marginTop: '0.65rem',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(139, 92, 246, 0.1)',
                border: '1px solid rgba(139, 92, 246, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div>
                <span style={{ fontSize: '0.75rem', color: '#A7A0B8' }}>Total to Transfer (شامل کارمزد): </span>
                <strong style={{ fontSize: '0.98rem', color: '#F5B942', marginLeft: '0.35rem' }}>
                  {formData.quote.totalIrtAmount.toLocaleString()} تومان
                </strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#A7A0B8' }}>
                نرخ مصوب: ۱ دلار = {formData.quote.adminUsdIrtRate.toLocaleString()} تومان • Valid until{' '}
                {new Date(formData.quote.quoteExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          ) : (
            <div
              role="alert"
              style={{
                marginTop: '0.65rem',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
                fontSize: '0.8rem',
                color: '#FCA5A5',
              }}
            >
              <span>
                {errors.quote ||
                  quoteError ||
                  (isQuoteExpired
                    ? 'IRT quote expired. Request a fresh authoritative quote before continuing.'
                    : 'Enter a valid USD amount to load an authoritative IRT quote.')}
              </span>
              <button
                type="button"
                onClick={() => void requestAuthoritativeQuote(formData.amountUsd)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Refresh Quote
              </button>
            </div>
          )}
        </div>

        {/* Field 2: Sender Card Last 4 Digits */}
        <div>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
            Sender Card (Last 4 Digits) <span style={{ color: '#EF4444' }}>*</span>
          </label>
          <input
            type="text"
            maxLength={4}
            value={formData.senderCardLast4}
            onChange={(e) => setFormData((prev) => ({ ...prev, senderCardLast4: e.target.value.replace(/[^0-9]/g, '') }))}
            placeholder="e.g. 8834"
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(21, 17, 33, 0.8)',
              border: `1.5px solid ${errors.senderCardLast4 ? '#EF4444' : 'rgba(255, 255, 255, 0.12)'}`,
              color: '#FFFFFF',
              fontSize: '0.92rem',
              fontWeight: 700,
              fontFamily: 'monospace',
              letterSpacing: '0.1em',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {errors.senderCardLast4 && <span style={{ fontSize: '0.75rem', color: '#EF4444', marginTop: '0.25rem', display: 'block' }}>{errors.senderCardLast4}</span>}
        </div>

        {/* Field 3: Bank Tracking Reference (شماره پیگیری) */}
        <div>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
            Bank Tracking Reference (شماره پیگیری) <span style={{ color: '#EF4444' }}>*</span>
          </label>
          <input
            type="text"
            value={formData.evidenceRef}
            onChange={(e) => setFormData((prev) => ({ ...prev, evidenceRef: e.target.value }))}
            placeholder="e.g. 74819203"
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(21, 17, 33, 0.8)',
              border: `1.5px solid ${errors.evidenceRef ? '#EF4444' : 'rgba(255, 255, 255, 0.12)'}`,
              color: '#FFFFFF',
              fontSize: '0.92rem',
              fontWeight: 700,
              fontFamily: 'monospace',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {errors.evidenceRef && <span style={{ fontSize: '0.75rem', color: '#EF4444', marginTop: '0.25rem', display: 'block' }}>{errors.evidenceRef}</span>}
        </div>

        {/* Field 4: Payment Date */}
        <div>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
            Payment Date
          </label>
          <input
            type="date"
            value={formData.paymentDate}
            onChange={(e) => setFormData((prev) => ({ ...prev, paymentDate: e.target.value }))}
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(21, 17, 33, 0.8)',
              border: '1.5px solid rgba(255, 255, 255, 0.12)',
              color: '#FFFFFF',
              fontSize: '0.88rem',
              fontWeight: 600,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Field 5: Optional Note */}
        <div>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
            Payment Description (Optional)
          </label>
          <input
            type="text"
            value={formData.adminNotes}
            onChange={(e) => setFormData((prev) => ({ ...prev, adminNotes: e.target.value }))}
            placeholder="Optional reference note"
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: 'rgba(21, 17, 33, 0.8)',
              border: '1.5px solid rgba(255, 255, 255, 0.12)',
              color: '#FFFFFF',
              fontSize: '0.88rem',
              fontWeight: 500,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Field 6: Receipt File Upload */}
        <div style={{ gridColumn: 'span 2' }}>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
            Payment Receipt Screenshot (PNG, JPG ≤ 5MB) <span style={{ color: '#EF4444' }}>*</span>
          </label>

          {formData.receiptPreview ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.85rem 1.25rem',
                borderRadius: '10px',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                border: '1.5px solid rgba(16, 185, 129, 0.35)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <FileText size={20} color="#10B981" />
                <div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF', display: 'block' }}>
                    {formData.receiptFileName || 'payment-receipt.jpg'}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: uploadingReceipt
                        ? '#F5B942'
                        : formData.receiptFileKey
                          ? '#10B981'
                          : '#EF4444',
                      fontWeight: 600,
                    }}
                  >
                    {uploadingReceipt
                      ? 'Uploading evidence...'
                      : formData.receiptFileKey
                        ? 'Receipt verified and ready for audit'
                        : 'Upload incomplete — remove and re-upload'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={removeReceipt}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#EF4444',
                  cursor: 'pointer',
                  padding: '4px',
                }}
                title="Remove receipt"
              >
                <X size={18} />
              </button>
            </div>
          ) : (
            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.5rem',
                borderRadius: '12px',
                backgroundColor: 'rgba(21, 17, 33, 0.65)',
                border: `1.5px dashed ${errors.receipt ? '#EF4444' : 'rgba(139, 92, 246, 0.35)'}`,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <UploadCloud size={28} color="#8B5CF6" style={{ marginBottom: '0.4rem' }} />
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF' }}>
                Click to browse or drag receipt screenshot
              </span>
              <span style={{ fontSize: '0.72rem', color: '#A7A0B8', marginTop: '0.2rem' }}>
                Supports PNG, JPEG, WEBP up to 5MB
              </span>
              <input type="file" accept="image/*,application/pdf" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          )}
          {errors.receipt && <span style={{ fontSize: '0.75rem', color: '#EF4444', marginTop: '0.25rem', display: 'block' }}>{errors.receipt}</span>}
        </div>
      </div>

      {/* ─── Navigation Buttons: Back & Continue to Review ────────────────── */}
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
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = '#FFFFFF';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.25)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = '#A7A0B8';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.1)';
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Payment Method</span>
        </button>

        <button
          type="button"
          onClick={handleValidateAndContinue}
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
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 8px 26px rgba(139, 92, 246, 0.65)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '0 6px 20px rgba(124, 58, 237, 0.45)';
          }}
        >
          <span>Continue to Review</span>
          <ArrowRight size={17} strokeWidth={2.5} />
        </button>
      </div>

      <style>{`
        @media (max-width: 640px) {
          .deposit-form-grid {
            grid-template-columns: 1fr !important;
          }
          .deposit-form-grid > div {
            grid-column: span 1 !important;
          }
        }
      `}</style>
    </div>
  );
};
