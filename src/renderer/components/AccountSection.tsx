// =============================================================================
// ACCOUNT SECTION COMPONENT - nucleus-bot
// Account info and management for SettingsView
// =============================================================================

import React from 'react';
import { AuthState } from '../../shared/types';
import './AccountSection.css';

interface AccountSectionProps {
  authState: AuthState;
  onSignIn: () => void;
  onSignOut: () => void;
  onBuyCredits: () => void;
  onManageSubscription: () => void;
}

const AccountSection: React.FC<AccountSectionProps> = ({
  authState,
  onSignIn,
  onSignOut,
  onBuyCredits,
  onManageSubscription,
}) => {
  if (!authState.isAuthenticated) {
    return (
      <div className="account-section">
        <div className="account-empty">
          <div className="empty-icon">
            <UserIcon />
          </div>
          <h3>Not Signed In</h3>
          <p>Sign in to use credits or subscribe to Pro</p>
          <button className="sign-in-btn" onClick={onSignIn}>
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const profile = authState.profile;
  const hasProSubscription = 
    profile?.subscription_tier === 'pro' &&
    profile?.subscription_status === 'active';

  return (
    <div className="account-section">
      {/* User Info */}
      <div className="account-header">
        <div className="user-avatar">
          {profile?.display_name?.[0] || authState.user?.email?.[0] || '?'}
        </div>
        <div className="user-info">
          <span className="user-name">
            {profile?.display_name || authState.user?.email?.split('@')[0]}
          </span>
          <span className="user-email">{authState.user?.email}</span>
        </div>
        {hasProSubscription && (
          <span className="user-badge pro">PRO</span>
        )}
      </div>

      {/* Credits & Subscription */}
      <div className="account-stats">
        {/* Credits */}
        <div className="stat-card">
          <div className="stat-header">
            <CreditIcon />
            <span>Credits</span>
          </div>
          <div className="stat-value">
            {(profile?.credit_balance ?? 0).toLocaleString()}
          </div>
          <button className="stat-action" onClick={onBuyCredits}>
            Buy More
          </button>
        </div>

        {/* Subscription */}
        <div className="stat-card">
          <div className="stat-header">
            <ProIcon />
            <span>Subscription</span>
          </div>
          <div className="stat-value">
            {hasProSubscription ? (
              <span className="status-active">Active</span>
            ) : (
              <span className="status-inactive">None</span>
            )}
          </div>
          <button 
            className="stat-action" 
            onClick={onManageSubscription}
          >
            {hasProSubscription ? 'Manage' : 'Subscribe'}
          </button>
        </div>
      </div>

      {/* Subscription Details */}
      {hasProSubscription && profile?.subscription_ends_at && (
        <div className="subscription-details">
          <span className="detail-label">Renews:</span>
          <span className="detail-value">
            {new Date(profile.subscription_ends_at).toLocaleDateString()}
          </span>
        </div>
      )}

      {/* Sign Out */}
      <div className="account-footer">
        <button className="sign-out-btn" onClick={onSignOut}>
          <LogOutIcon />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};

// Icons
const UserIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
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

const LogOutIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

export default AccountSection;
