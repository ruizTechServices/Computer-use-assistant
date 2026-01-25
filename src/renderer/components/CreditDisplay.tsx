// =============================================================================
// CREDIT DISPLAY COMPONENT - nucleus-bot
// Shows credit balance, subscription status, or sign-in prompt in header
// =============================================================================

import React from 'react';
import { AuthState } from '../../shared/types';
import './CreditDisplay.css';

interface CreditDisplayProps {
  authState: AuthState;
  onSignInClick: () => void;
  onBuyCreditsClick: () => void;
  onRefresh: () => void;
}

const CreditDisplay: React.FC<CreditDisplayProps> = ({
  authState,
  onSignInClick,
  onBuyCreditsClick,
  onRefresh,
}) => {
  // Loading state
  if (authState.isLoading) {
    return (
      <div className="credit-display loading">
        <div className="credit-spinner" />
      </div>
    );
  }

  // Not authenticated - show sign in button
  if (!authState.isAuthenticated) {
    return (
      <button className="credit-display sign-in" onClick={onSignInClick}>
        <UserIcon />
        <span>Sign In</span>
      </button>
    );
  }

  // Has active Pro subscription
  const profile = authState.profile;
  const hasProSubscription = 
    profile?.subscription_tier === 'pro' &&
    profile?.subscription_status === 'active';

  if (hasProSubscription) {
    return (
      <div className="credit-display pro">
        <ProBadge />
        <span className="pro-label">Pro</span>
      </div>
    );
  }

  // Show credit balance
  const creditBalance = profile?.credit_balance ?? 0;
  const isLow = creditBalance < 10;
  const isEmpty = creditBalance === 0;

  return (
    <div className={`credit-display credits ${isEmpty ? 'empty' : isLow ? 'low' : ''}`}>
      <button 
        className="credit-info"
        onClick={onBuyCreditsClick}
        title={isEmpty ? 'Buy credits to continue' : `${creditBalance} credits remaining`}
      >
        <CreditIcon />
        <span className="credit-amount">{formatCredits(creditBalance)}</span>
      </button>
      <button 
        className="refresh-btn"
        onClick={onRefresh}
        title="Refresh balance"
      >
        <RefreshIcon />
      </button>
    </div>
  );
};

// Format credits for display
function formatCredits(credits: number): string {
  if (credits >= 1000) {
    return `${(credits / 1000).toFixed(1)}k`;
  }
  return credits.toString();
}

// Icons
const UserIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const CreditIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v12M6 12h12" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
);

const ProBadge = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
  </svg>
);

export default CreditDisplay;
