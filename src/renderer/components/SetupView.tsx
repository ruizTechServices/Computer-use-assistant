// =============================================================================
// SETUP VIEW COMPONENT - nucleus-bot
// First-run setup for credits/subscription mode
// =============================================================================

import React from 'react';
import './SetupView.css';

interface SetupViewProps {
  onContinue: () => void;
  onSignIn: () => void;
}

const SetupView: React.FC<SetupViewProps> = ({ onContinue, onSignIn }) => {
  return (
    <div className="setup-view">
      <div className="setup-container">
        <div className="setup-header">
          <div className="setup-logo">[N]</div>
          <h1>Nucleus Bot</h1>
          <p className="setup-subtitle">Your AI-powered desktop companion</p>
        </div>

        <div className="setup-options">
          <button className="setup-option premium" onClick={onSignIn}>
            <div className="option-icon">*</div>
            <div className="option-content">
              <h3>Sign In</h3>
              <p>Use Google or email to access credits and subscriptions</p>
            </div>
          </button>

          <button className="setup-option" onClick={onContinue}>
            <div className="option-icon">[N]</div>
            <div className="option-content">
              <h3>Continue Without Sign-In</h3>
              <p>You can sign in later from Settings</p>
            </div>
          </button>

          <p className="setup-note">
            Nucleus Bot routes all AI requests through the secure backend. No API keys are stored locally.
          </p>
        </div>
      </div>
    </div>
  );
};

export default SetupView;
