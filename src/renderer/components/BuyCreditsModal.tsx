// =============================================================================
// BUY CREDITS MODAL COMPONENT - nucleus-bot
// Purchase credit packages or subscribe to Pro
// =============================================================================

import React, { useState, useEffect } from 'react';
import { CreditPackage, SubscriptionPlan } from '../../shared/types';
import './BuyCreditsModal.css';

interface BuyCreditsModalProps {
  currentCredits: number;
  hasSubscription: boolean;
  onClose: () => void;
  getCreditPackages: () => Promise<CreditPackage[]>;
  getSubscriptionPlans: () => Promise<SubscriptionPlan[]>;
  openBuyCredits: (packageId: string) => Promise<{ success: boolean; error?: string }>;
  openSubscribe: () => Promise<{ success: boolean; error?: string }>;
}

type Tab = 'credits' | 'subscription';

const BuyCreditsModal: React.FC<BuyCreditsModalProps> = ({
  currentCredits,
  hasSubscription,
  onClose,
  getCreditPackages,
  getSubscriptionPlans,
  openBuyCredits,
  openSubscribe,
}) => {
  const [tab, setTab] = useState<Tab>('credits');
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch packages and plans on mount
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [pkgs, pls] = await Promise.all([
          getCreditPackages(),
          getSubscriptionPlans(),
        ]);
        setPackages(pkgs);
        setPlans(pls);
      } catch (err) {
        console.error('Failed to fetch pricing:', err);
        setError('Failed to load pricing. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [getCreditPackages, getSubscriptionPlans]);

  const handleBuyCredits = async (packageId: string) => {
    setIsPurchasing(packageId);
    setError(null);
    
    try {
      const result = await openBuyCredits(packageId);
      if (result.success) {
        // Stripe checkout opened in browser
        onClose();
      } else {
        setError(result.error || 'Failed to start checkout');
      }
    } catch (err) {
      setError('An unexpected error occurred');
    } finally {
      setIsPurchasing(null);
    }
  };

  const handleSubscribe = async () => {
    setIsPurchasing('subscription');
    setError(null);
    
    try {
      const result = await openSubscribe();
      if (result.success) {
        // Stripe checkout opened in browser
        onClose();
      } else {
        setError(result.error || 'Failed to start checkout');
      }
    } catch (err) {
      setError('An unexpected error occurred');
    } finally {
      setIsPurchasing(null);
    }
  };

  return (
    <div className="buy-credits-overlay" onClick={onClose}>
      <div className="buy-credits-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="buy-credits-header">
          <div>
            <h2>Get More Credits</h2>
            <p className="current-balance">
              Current balance: <strong>{currentCredits}</strong> credits
            </p>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>

        {/* Tabs */}
        {!hasSubscription && (
          <div className="buy-credits-tabs">
            <button
              className={`tab ${tab === 'credits' ? 'active' : ''}`}
              onClick={() => setTab('credits')}
            >
              <CreditIcon />
              <span>Buy Credits</span>
            </button>
            <button
              className={`tab ${tab === 'subscription' ? 'active' : ''}`}
              onClick={() => setTab('subscription')}
            >
              <ProIcon />
              <span>Go Pro</span>
            </button>
          </div>
        )}

        {/* Content */}
        <div className="buy-credits-content">
          {isLoading ? (
            <div className="loading-state">
              <div className="loading-spinner" />
              <p>Loading pricing...</p>
            </div>
          ) : error ? (
            <div className="error-state">
              <ErrorIcon />
              <p>{error}</p>
              <button onClick={() => window.location.reload()}>Retry</button>
            </div>
          ) : tab === 'credits' ? (
            <div className="packages-grid">
              {packages.map((pkg) => (
                <div 
                  key={pkg.id} 
                  className={`package-card ${pkg.badge === 'Popular' ? 'popular' : ''}`}
                >
                  {pkg.badge && <span className="package-badge">{pkg.badge}</span>}
                  <h3 className="package-name">{pkg.name}</h3>
                  <div className="package-credits">
                    <span className="credits-amount">{pkg.credits.toLocaleString()}</span>
                    <span className="credits-label">credits</span>
                  </div>
                  <div className="package-price">{pkg.price_display}</div>
                  <div className="package-rate">
                    ~${(pkg.credits / (pkg.price_cents / 100)).toFixed(0)} credits/$
                  </div>
                  <button
                    className="buy-btn"
                    onClick={() => handleBuyCredits(pkg.id)}
                    disabled={isPurchasing !== null}
                  >
                    {isPurchasing === pkg.id ? (
                      <span className="btn-spinner" />
                    ) : (
                      'Buy Now'
                    )}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="subscription-section">
              {plans.map((plan) => (
                <div key={plan.id} className="subscription-card">
                  <div className="subscription-header">
                    <div className="pro-badge">
                      <ProIcon />
                      <span>PRO</span>
                    </div>
                    <h3>{plan.name}</h3>
                    <div className="subscription-price">
                      <span className="price">{plan.price_display}</span>
                      <span className="period">/month</span>
                    </div>
                  </div>
                  
                  <ul className="subscription-features">
                    {plan.features.map((feature, idx) => (
                      <li key={idx}>
                        <CheckIcon />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    className="subscribe-btn"
                    onClick={handleSubscribe}
                    disabled={isPurchasing !== null || hasSubscription}
                  >
                    {hasSubscription ? (
                      'Already Subscribed'
                    ) : isPurchasing === 'subscription' ? (
                      <span className="btn-spinner" />
                    ) : (
                      'Subscribe Now'
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="buy-credits-footer">
          <p>Secure checkout powered by Stripe</p>
        </div>
      </div>
    </div>
  );
};

// Icons
const CloseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const CreditIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v12M6 12h12" />
  </svg>
);

const ProIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
  </svg>
);

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const ErrorIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

export default BuyCreditsModal;
