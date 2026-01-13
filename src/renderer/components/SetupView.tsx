// =============================================================================
// SETUP VIEW COMPONENT - gio-assistant
// First-run setup for API key or subscription
// =============================================================================

import React, { useState } from 'react';
import './SetupView.css';

interface SetupViewProps {
  onComplete: (apiKey: string) => void;
}

type SetupMode = 'choose' | 'apikey' | 'subscribe';

const SetupView: React.FC<SetupViewProps> = ({ onComplete }) => {
  const [mode, setMode] = useState<SetupMode>('choose');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleApiKeySubmit = async () => {
    if (!apiKey.trim()) {
      setError('Please enter your API key');
      return;
    }

    if (!apiKey.startsWith('sk-ant-')) {
      setError('Invalid API key format. Should start with "sk-ant-"');
      return;
    }

    setLoading(true);
    setError('');

    // Validate the API key by making a test request
    try {
      // For now, just accept the key format
      // In production, you'd want to make a test API call
      await new Promise(resolve => setTimeout(resolve, 500));
      onComplete(apiKey);
    } catch (err) {
      setError('Failed to validate API key. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = () => {
    // TODO: Implement Stripe checkout or redirect to subscription page
    // For now, show a placeholder
    alert('Subscription feature coming soon! Please use your own API key for now.');
    setMode('apikey');
  };

  return (
    <div className="setup-view">
      <div className="setup-container">
        {/* Logo/Header */}
        <div className="setup-header">
          <div className="setup-logo">🤖</div>
          <h1>Gio Assistant</h1>
          <p className="setup-subtitle">Your AI-powered desktop companion</p>
        </div>

        {/* Choose Mode */}
        {mode === 'choose' && (
          <div className="setup-options">
            <button 
              className="setup-option"
              onClick={() => setMode('apikey')}
            >
              <div className="option-icon">🔑</div>
              <div className="option-content">
                <h3>Use Your API Key</h3>
                <p>Bring your own Claude API key from Anthropic</p>
              </div>
              <span className="option-price">Free</span>
            </button>

            <button 
              className="setup-option premium"
              onClick={() => setMode('subscribe')}
            >
              <div className="option-icon">✨</div>
              <div className="option-content">
                <h3>Subscribe</h3>
                <p>We handle the API — just chat away</p>
              </div>
              <span className="option-price">$9/mo</span>
            </button>

            <p className="setup-note">
              Not sure? Start with your own key — you can switch anytime.
            </p>
          </div>
        )}

        {/* API Key Input */}
        {mode === 'apikey' && (
          <div className="setup-form">
            <button 
              className="back-btn"
              onClick={() => setMode('choose')}
            >
              ← Back
            </button>

            <h2>Enter Your API Key</h2>
            <p className="form-hint">
              Get your API key from{' '}
              <a 
                href="https://console.anthropic.com/settings/keys" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                console.anthropic.com
              </a>
            </p>

            <div className="input-group">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-ant-..."
                className={error ? 'error' : ''}
              />
              {error && <span className="error-message">{error}</span>}
            </div>

            <button 
              className="submit-btn"
              onClick={handleApiKeySubmit}
              disabled={loading}
            >
              {loading ? 'Validating...' : 'Continue'}
            </button>

            <p className="privacy-note">
              🔒 Your API key is stored locally and never sent to our servers.
            </p>
          </div>
        )}

        {/* Subscribe */}
        {mode === 'subscribe' && (
          <div className="setup-form">
            <button 
              className="back-btn"
              onClick={() => setMode('choose')}
            >
              ← Back
            </button>

            <h2>Subscribe to Gio Assistant</h2>
            
            <div className="plan-details">
              <div className="plan-header">
                <span className="plan-name">Pro Plan</span>
                <span className="plan-price">$9<span>/month</span></span>
              </div>
              <ul className="plan-features">
                <li>✓ Unlimited conversations</li>
                <li>✓ No API key needed</li>
                <li>✓ Priority support</li>
                <li>✓ Early access to new features</li>
              </ul>
            </div>

            <button 
              className="submit-btn premium"
              onClick={handleSubscribe}
            >
              Subscribe Now
            </button>

            <p className="privacy-note">
              Cancel anytime. Powered by Stripe.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default SetupView;
