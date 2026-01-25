// =============================================================================
// SETTINGS VIEW COMPONENT - nucleus-bot
// User preferences and configuration with auth integration
// =============================================================================

import React, { useState } from 'react';
import { AppConfig, SecurityMode, AuthState, AuthMode } from '../../shared/types';
import AccountSection from './AccountSection';
import AuthModeSelector from './AuthModeSelector';
import './SettingsView.css';

interface SettingsViewProps {
  config: AppConfig;
  onUpdate: (updates: Partial<AppConfig>) => void;
  onClose: () => void;
  // Auth integration
  authState: AuthState;
  onSignIn: () => void;
  onSignOut: () => void;
  onBuyCredits: () => void;
  onManageSubscription: () => void;
  onAuthModeChange: (mode: AuthMode) => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ 
  config, 
  onUpdate, 
  onClose,
  authState,
  onSignIn,
  onSignOut,
  onBuyCredits,
  onManageSubscription,
  onAuthModeChange,
}) => {
  const [localConfig, setLocalConfig] = useState(config);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showOpenAIApiKey, setShowOpenAIApiKey] = useState(false);
  const [newApiKey, setNewApiKey] = useState('');
  const [newOpenAIApiKey, setNewOpenAIApiKey] = useState('');
  const [saved, setSaved] = useState(false);

  const handleSecurityModeChange = (mode: SecurityMode) => {
    setLocalConfig(prev => ({ ...prev, securityMode: mode }));
  };

  const handleSave = () => {
    onUpdate(localConfig);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleApiKeyUpdate = () => {
    if (newApiKey.trim() && newApiKey.startsWith('sk-ant-')) {
      onUpdate({ apiKey: newApiKey });
      setNewApiKey('');
      setShowApiKey(false);
    }
  };

  const handleClearApiKey = () => {
    if (confirm('Are you sure you want to remove your API key?')) {
      onUpdate({ apiKey: null });
    }
  };

  const handleOpenAIApiKeyUpdate = () => {
    if (newOpenAIApiKey.trim() && newOpenAIApiKey.startsWith('sk-')) {
      onUpdate({ openaiApiKey: newOpenAIApiKey });
      setNewOpenAIApiKey('');
      setShowOpenAIApiKey(false);
    }
  };

  const handleClearOpenAIApiKey = () => {
    if (confirm('Are you sure you want to remove your OpenAI API key?')) {
      onUpdate({ openaiApiKey: null });
    }
  };

  // Computed values for AuthModeSelector
  const hasApiKey = !!config.apiKey || !!config.openaiApiKey;
  const hasCredits = (authState.profile?.credit_balance ?? 0) > 0;
  const hasSubscription = 
    authState.profile?.subscription_tier === 'pro' &&
    authState.profile?.subscription_status === 'active';

  return (
    <div className="settings-view">
      <div className="settings-header">
        <button className="back-btn" onClick={onClose}>
          ← Back
        </button>
        <h1>Settings</h1>
      </div>

      <div className="settings-content">
        {/* ===== Account Section ===== */}
        <section className="settings-section">
          <h2>Account</h2>
          <AccountSection
            authState={authState}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onBuyCredits={onBuyCredits}
            onManageSubscription={onManageSubscription}
          />
        </section>

        {/* ===== API Access Mode ===== */}
        <section className="settings-section">
          <AuthModeSelector
            currentMode={config.authMode || 'own_keys'}
            isAuthenticated={authState.isAuthenticated}
            hasApiKey={hasApiKey}
            hasCredits={hasCredits}
            hasSubscription={hasSubscription}
            onModeChange={onAuthModeChange}
            onSignInRequired={onSignIn}
          />
        </section>

        {/* ===== Security Mode ===== */}
        <section className="settings-section">
          <h2>Security Mode</h2>
          <p className="section-description">
            Control how the assistant executes system commands
          </p>

          <div className="security-options">
            <label className={`security-option ${localConfig.securityMode === 'autonomous' ? 'active' : ''}`}>
              <input
                type="radio"
                name="securityMode"
                checked={localConfig.securityMode === 'autonomous'}
                onChange={() => handleSecurityModeChange('autonomous')}
              />
              <div className="option-info">
                <span className="option-title">🚀 Autonomous</span>
                <span className="option-desc">Execute all commands without asking (logged)</span>
              </div>
            </label>

            <label className={`security-option ${localConfig.securityMode === 'confirm-risky' ? 'active' : ''}`}>
              <input
                type="radio"
                name="securityMode"
                checked={localConfig.securityMode === 'confirm-risky'}
                onChange={() => handleSecurityModeChange('confirm-risky')}
              />
              <div className="option-info">
                <span className="option-title">⚖️ Balanced</span>
                <span className="option-desc">Confirm risky commands (open, curl, etc.)</span>
              </div>
            </label>

            <label className={`security-option ${localConfig.securityMode === 'confirm-all' ? 'active' : ''}`}>
              <input
                type="radio"
                name="securityMode"
                checked={localConfig.securityMode === 'confirm-all'}
                onChange={() => handleSecurityModeChange('confirm-all')}
              />
              <div className="option-info">
                <span className="option-title">🔒 Strict</span>
                <span className="option-desc">Confirm every command before execution</span>
              </div>
            </label>
          </div>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={localConfig.allowBlockedCommandsWithConfirmation}
              onChange={(e) => setLocalConfig(prev => ({
                ...prev,
                allowBlockedCommandsWithConfirmation: e.target.checked
              }))}
            />
            Allow blocked commands after confirmation
          </label>
        </section>

        {/* ===== API Keys (only show when in own_keys mode) ===== */}
        {config.authMode === 'own_keys' && (
          <>
            {/* Anthropic API Key */}
            <section className="settings-section">
              <h2>Anthropic API Key</h2>
              <p className="section-description">
                Your Anthropic API key for Claude access
              </p>

              {config.apiKey ? (
                <div className="api-key-status">
                  <div className="key-display">
                    <span className="key-icon">🔑</span>
                    <span className="key-value">
                      {showApiKey ? config.apiKey : '••••••••' + config.apiKey.slice(-8)}
                    </span>
                    <button 
                      className="icon-btn"
                      onClick={() => setShowApiKey(!showApiKey)}
                    >
                      {showApiKey ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                  <button className="danger-btn" onClick={handleClearApiKey}>
                    Remove Key
                  </button>
                </div>
              ) : (
                <div className="api-key-input">
                  <input
                    type="password"
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    placeholder="sk-ant-..."
                  />
                  <button 
                    className="primary-btn"
                    onClick={handleApiKeyUpdate}
                    disabled={!newApiKey.trim()}
                  >
                    Save Key
                  </button>
                </div>
              )}
            </section>

            {/* OpenAI API Key */}
            <section className="settings-section">
              <h2>OpenAI API Key</h2>
              <p className="section-description">
                Your OpenAI API key for GPT-4o and other models
              </p>

              {config.openaiApiKey ? (
                <div className="api-key-status">
                  <div className="key-display">
                    <span className="key-icon">🔑</span>
                    <span className="key-value">
                      {showOpenAIApiKey ? config.openaiApiKey : '••••••••' + config.openaiApiKey.slice(-8)}
                    </span>
                    <button 
                      className="icon-btn"
                      onClick={() => setShowOpenAIApiKey(!showOpenAIApiKey)}
                    >
                      {showOpenAIApiKey ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                  <button className="danger-btn" onClick={handleClearOpenAIApiKey}>
                    Remove Key
                  </button>
                </div>
              ) : (
                <div className="api-key-input">
                  <input
                    type="password"
                    value={newOpenAIApiKey}
                    onChange={(e) => setNewOpenAIApiKey(e.target.value)}
                    placeholder="sk-..."
                  />
                  <button 
                    className="primary-btn"
                    onClick={handleOpenAIApiKeyUpdate}
                    disabled={!newOpenAIApiKey.trim()}
                  >
                    Save Key
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* Keyboard Shortcut */}
        <section className="settings-section">
          <h2>Global Shortcut</h2>
          <p className="section-description">
            Keyboard shortcut to show/hide the assistant
          </p>
          
          <div className="shortcut-display">
            <kbd>{config.globalHotkey.replace('CommandOrControl', '⌘/Ctrl')}</kbd>
            <span className="shortcut-note">Restart app to change</span>
          </div>
        </section>

        {/* File Creation */}
        <section className="settings-section">
          <h2>File Creation</h2>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={localConfig.autoOpenCreatedFiles}
              onChange={(e) => setLocalConfig(prev => ({
                ...prev,
                autoOpenCreatedFiles: e.target.checked
              }))}
            />
            Auto-open files after creation
          </label>
        </section>

        {/* Theme */}
        <section className="settings-section">
          <h2>Appearance</h2>
          <div className="theme-options">
            <button 
              className={`theme-btn ${localConfig.theme === 'dark' ? 'active' : ''}`}
              onClick={() => setLocalConfig(prev => ({ ...prev, theme: 'dark' }))}
            >
              🌙 Dark
            </button>
            <button 
              className={`theme-btn ${localConfig.theme === 'light' ? 'active' : ''}`}
              onClick={() => setLocalConfig(prev => ({ ...prev, theme: 'light' }))}
              disabled
            >
              ☀️ Light (soon)
            </button>
            <button 
              className={`theme-btn ${localConfig.theme === 'system' ? 'active' : ''}`}
              onClick={() => setLocalConfig(prev => ({ ...prev, theme: 'system' }))}
              disabled
            >
              💻 System (soon)
            </button>
          </div>
        </section>

        {/* About */}
        <section className="settings-section">
          <h2>About</h2>
          <div className="about-info">
            <p><strong>Nucleus Bot</strong> v1.0.0</p>
            <p>Built by <a href="https://ruiztechservices.com" target="_blank" rel="noopener">ruizTechServices LLC</a></p>
            <p className="copyright">© 2024 Luis Giovanni Ruiz</p>
          </div>
        </section>

        {/* Support */}
        <section className="settings-section">
          <h2>Support</h2>
          <div className="support-info">
            <p>Having issues or concerns?</p>
            <a 
              href="https://www.luis-ruiz.com/contact"
              target="_blank"
              rel="noopener noreferrer"
              className="support-link"
            >
              📧 Contact Support
            </a>
          </div>
        </section>
      </div>

      {/* Save Button */}
      <div className="settings-footer">
        <button className="save-btn" onClick={handleSave}>
          {saved ? '✓ Saved!' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
};

export default SettingsView;
