// =============================================================================
// AUTH MODE SELECTOR COMPONENT - nucleus-bot
// Switch between own_keys, credits, and subscription modes
// =============================================================================

import React from 'react';
import { AuthMode } from '../../shared/types';
import './AuthModeSelector.css';

interface AuthModeSelectorProps {
  currentMode: AuthMode;
  isAuthenticated: boolean;
  hasApiKey: boolean;
  hasCredits: boolean;
  hasSubscription: boolean;
  onModeChange: (mode: AuthMode) => void;
  onSignInRequired: () => void;
}

const AuthModeSelector: React.FC<AuthModeSelectorProps> = ({
  currentMode,
  isAuthenticated,
  hasApiKey,
  hasCredits,
  hasSubscription,
  onModeChange,
  onSignInRequired,
}) => {
  const handleModeSelect = (mode: AuthMode) => {
    // If selecting credits or subscription mode, require auth
    if ((mode === 'credits' || mode === 'subscription') && !isAuthenticated) {
      onSignInRequired();
      return;
    }
    onModeChange(mode);
  };

  return (
    <div className="auth-mode-selector">
      <h3 className="selector-title">API Access Mode</h3>
      <p className="selector-description">
        Choose how you want to access AI models
      </p>

      <div className="mode-options">
        {/* Own Keys Mode */}
        <button
          className={`mode-option ${currentMode === 'own_keys' ? 'active' : ''} ${!hasApiKey ? 'disabled-hint' : ''}`}
          onClick={() => handleModeSelect('own_keys')}
        >
          <div className="mode-icon">
            <KeyIcon />
          </div>
          <div className="mode-info">
            <span className="mode-name">Own API Keys</span>
            <span className="mode-desc">Use your own Anthropic/OpenAI keys</span>
          </div>
          {currentMode === 'own_keys' && <CheckIcon className="mode-check" />}
          {!hasApiKey && currentMode !== 'own_keys' && (
            <span className="mode-status">No key set</span>
          )}
        </button>

        {/* Credits Mode */}
        <button
          className={`mode-option ${currentMode === 'credits' ? 'active' : ''}`}
          onClick={() => handleModeSelect('credits')}
        >
          <div className="mode-icon credits">
            <CreditIcon />
          </div>
          <div className="mode-info">
            <span className="mode-name">Pay-Per-Use Credits</span>
            <span className="mode-desc">Buy credits, use as needed</span>
          </div>
          {currentMode === 'credits' && <CheckIcon className="mode-check" />}
          {!isAuthenticated && (
            <span className="mode-status">Sign in required</span>
          )}
          {isAuthenticated && hasCredits && currentMode !== 'credits' && (
            <span className="mode-status success">Credits available</span>
          )}
        </button>

        {/* Subscription Mode */}
        <button
          className={`mode-option ${currentMode === 'subscription' ? 'active' : ''} ${hasSubscription ? 'pro' : ''}`}
          onClick={() => handleModeSelect('subscription')}
        >
          <div className="mode-icon subscription">
            <ProIcon />
          </div>
          <div className="mode-info">
            <span className="mode-name">
              Nucleus Pro
              {hasSubscription && <span className="pro-badge">ACTIVE</span>}
            </span>
            <span className="mode-desc">$300/mo unlimited access</span>
          </div>
          {currentMode === 'subscription' && <CheckIcon className="mode-check" />}
          {!isAuthenticated && (
            <span className="mode-status">Sign in required</span>
          )}
        </button>
      </div>

      {/* Info text */}
      <div className="mode-footer">
        {currentMode === 'own_keys' && (
          <p>You&apos;re using your own API keys. API costs are billed directly by the provider.</p>
        )}
        {currentMode === 'credits' && (
          <p>Credits are deducted based on model usage. Buy more anytime.</p>
        )}
        {currentMode === 'subscription' && (
          <p>
            {hasSubscription 
              ? 'Unlimited access to all models. Your subscription is active.'
              : 'Subscribe for unlimited access to all AI models.'}
          </p>
        )}
      </div>
    </div>
  );
};

// Icons
const KeyIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
  </svg>
);

const CreditIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v12M6 12h12" />
  </svg>
);

const ProIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
  </svg>
);

const CheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export default AuthModeSelector;
