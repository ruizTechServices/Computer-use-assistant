// =============================================================================
// INSUFFICIENT CREDITS MODAL COMPONENT - nucleus-bot
// Shown when user tries to send message without enough credits
// =============================================================================

import React from 'react';
import './InsufficientCreditsModal.css';

interface InsufficientCreditsModalProps {
  creditsNeeded: number;
  creditsAvailable: number;
  modelName: string;
  onBuyCredits: () => void;
  onUseOwnKey: () => void;
  onClose: () => void;
}

const InsufficientCreditsModal: React.FC<InsufficientCreditsModalProps> = ({
  creditsNeeded,
  creditsAvailable,
  modelName,
  onBuyCredits,
  onUseOwnKey,
  onClose,
}) => {
  return (
    <div className="insufficient-credits-overlay" onClick={onClose}>
      <div className="insufficient-credits-modal" onClick={(e) => e.stopPropagation()}>
        {/* Icon */}
        <div className="modal-icon">
          <WarningIcon />
        </div>

        {/* Content */}
        <div className="modal-content">
          <h2>Not Enough Credits</h2>
          <p className="modal-description">
            You need <strong>{creditsNeeded} credits</strong> to use {modelName}, 
            but you only have <strong>{creditsAvailable} credits</strong>.
          </p>

          {/* Credit comparison */}
          <div className="credit-comparison">
            <div className="credit-item needed">
              <span className="label">Required</span>
              <span className="value">{creditsNeeded}</span>
            </div>
            <div className="credit-separator">
              <MinusIcon />
            </div>
            <div className="credit-item available">
              <span className="label">Available</span>
              <span className="value">{creditsAvailable}</span>
            </div>
            <div className="credit-separator">
              <EqualsIcon />
            </div>
            <div className="credit-item shortage">
              <span className="label">Short</span>
              <span className="value">{creditsNeeded - creditsAvailable}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="modal-actions">
          <button className="buy-btn" onClick={onBuyCredits}>
            <CreditIcon />
            <span>Buy Credits</span>
          </button>
          <button className="own-key-btn" onClick={onUseOwnKey}>
            <KeyIcon />
            <span>Use Own API Key</span>
          </button>
        </div>

        {/* Tip */}
        <div className="modal-tip">
          <LightbulbIcon />
          <p>
            <strong>Tip:</strong> Switch to a smaller model like GPT-4o Mini or 
            Claude Haiku to use fewer credits per message.
          </p>
        </div>

        {/* Close button */}
        <button className="close-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>
    </div>
  );
};

// Icons
const WarningIcon = () => (
  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
  </svg>
);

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

const KeyIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
  </svg>
);

const MinusIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const EqualsIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="5" y1="9" x2="19" y2="9" />
    <line x1="5" y1="15" x2="19" y2="15" />
  </svg>
);

const LightbulbIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.75V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.25A7 7 0 0 0 12 2z" />
  </svg>
);

export default InsufficientCreditsModal;
