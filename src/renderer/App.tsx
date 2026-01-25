// =============================================================================
// APP COMPONENT - nucleus-bot
// Main application component with view routing
// Integrated with auth, credits, and payment modals
// =============================================================================

import React, { useState, useEffect } from 'react';
import ChatModal from './components/ChatModal';
import SetupView from './components/SetupView';
import SettingsView from './components/SettingsView';
import LoginModal from './components/LoginModal';
import BuyCreditsModal from './components/BuyCreditsModal';
import InsufficientCreditsModal from './components/InsufficientCreditsModal';
import { useAuth } from './hooks';
import { AppConfig, ToolCall, AuthMode } from '../shared/types';
import './styles/App.css';

type View = 'chat' | 'setup' | 'settings';

// Data passed to InsufficientCreditsModal
interface InsufficientCreditsData {
  creditsNeeded: number;
  creditsAvailable: number;
  modelName: string;
}

const App: React.FC = () => {
  // ---------------------------------------------------------------------------
  // View state
  // ---------------------------------------------------------------------------
  const [view, setView] = useState<View>('chat');
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    toolCall: ToolCall;
    conversationId: string;
  } | null>(null);

  // ---------------------------------------------------------------------------
  // Auth hook
  // ---------------------------------------------------------------------------
  const auth = useAuth();

  // ---------------------------------------------------------------------------
  // Modal state
  // ---------------------------------------------------------------------------
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showBuyCreditsModal, setShowBuyCreditsModal] = useState(false);
  const [showInsufficientCreditsModal, setShowInsufficientCreditsModal] = useState(false);
  const [insufficientCreditsData, setInsufficientCreditsData] = useState<InsufficientCreditsData | null>(null);

  // ---------------------------------------------------------------------------
  // Load initial config
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const loadedConfig = await window.electronAPI.getConfig();
        setConfig(loadedConfig);
        
        // Check if we need setup (no API key and not using credits/subscription)
        const hasApiAccess = 
          loadedConfig.apiKey || 
          loadedConfig.authMode === 'credits' || 
          loadedConfig.authMode === 'subscription';
        
        if (!hasApiAccess) {
          setView('setup');
        }
        
        // Check URL hash for routing
        const hash = window.location.hash;
        if (hash === '#/setup') {
          setView('setup');
        } else if (hash === '#/settings') {
          setView('settings');
        }
      } catch (error) {
        console.error('Failed to load config:', error);
      } finally {
        setLoading(false);
      }
    };

    loadConfig();
  }, []);

  // ---------------------------------------------------------------------------
  // Listen for tool confirmation requests
  // ---------------------------------------------------------------------------
  useEffect(() => {
    window.electronAPI.onToolConfirmationRequest((data) => {
      setPendingConfirmation(data);
    });
  }, []);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  // Tool confirmation response
  const handleToolConfirmation = async (approved: boolean) => {
    if (!pendingConfirmation) return;
    
    await window.electronAPI.respondToToolConfirmation(
      pendingConfirmation.toolCall.id,
      approved
    );
    setPendingConfirmation(null);
  };

  // Setup completion
  const handleSetupComplete = async (apiKey: string) => {
    await window.electronAPI.saveConfig({ apiKey });
    const newConfig = await window.electronAPI.getConfig();
    setConfig(newConfig);
    setView('chat');
  };

  // Settings update
  const handleSettingsUpdate = async (updates: Partial<AppConfig>) => {
    await window.electronAPI.saveConfig(updates);
    const newConfig = await window.electronAPI.getConfig();
    setConfig(newConfig);
  };

  // ---------------------------------------------------------------------------
  // Auth/Credit modal handlers
  // ---------------------------------------------------------------------------

  const handleShowLogin = () => {
    setShowLoginModal(true);
  };

  const handleLoginSuccess = () => {
    setShowLoginModal(false);
  };

  const handleShowBuyCredits = () => {
    // If not authenticated, show login first
    if (!auth.isAuthenticated) {
      setShowLoginModal(true);
      return;
    }
    setShowBuyCreditsModal(true);
  };

  const handleShowInsufficientCredits = (data: InsufficientCreditsData) => {
    setInsufficientCreditsData(data);
    setShowInsufficientCreditsModal(true);
  };

  const handleInsufficientCreditsBuyCredits = () => {
    setShowInsufficientCreditsModal(false);
    setShowBuyCreditsModal(true);
  };

  const handleInsufficientCreditsUseOwnKey = () => {
    setShowInsufficientCreditsModal(false);
    setView('settings');
  };

  // Auth mode change
  const handleAuthModeChange = async (mode: AuthMode) => {
    await handleSettingsUpdate({ authMode: mode });
  };

  // Sign out
  const handleSignOut = async () => {
    await auth.signOut();
    // If user was using credits/subscription mode, switch to own_keys
    if (config?.authMode === 'credits' || config?.authMode === 'subscription') {
      await handleSettingsUpdate({ authMode: 'own_keys' });
    }
  };

  // Manage subscription (opens Stripe portal)
  const handleManageSubscription = async () => {
    // For now, just open buy credits modal on subscription tab
    setShowBuyCreditsModal(true);
  };

  // ---------------------------------------------------------------------------
  // Loading state
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="app loading">
        <div className="loading-spinner" />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="app">
      {/* ===== Tool Confirmation Dialog ===== */}
      {pendingConfirmation && (
        <div className="confirmation-overlay">
          <div className="confirmation-dialog">
            <h3>Confirm Action</h3>
            <p>The assistant wants to execute:</p>
            <code className="command-preview">
              {pendingConfirmation.toolCall.name === 'bash' 
                ? (pendingConfirmation.toolCall.input as { command: string }).command
                : JSON.stringify(pendingConfirmation.toolCall.input)
              }
            </code>
            <div className="confirmation-actions">
              <button 
                className="btn-cancel"
                onClick={() => handleToolConfirmation(false)}
              >
                Cancel
              </button>
              <button 
                className="btn-confirm"
                onClick={() => handleToolConfirmation(true)}
              >
                Allow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Login Modal ===== */}
      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          onSuccess={handleLoginSuccess}
        />
      )}

      {/* ===== Buy Credits Modal ===== */}
      {showBuyCreditsModal && (
        <BuyCreditsModal
          currentCredits={auth.creditBalance}
          hasSubscription={auth.hasActiveSubscription}
          onClose={() => setShowBuyCreditsModal(false)}
          getCreditPackages={auth.getCreditPackages}
          getSubscriptionPlans={auth.getSubscriptionPlans}
          openBuyCredits={auth.openBuyCredits}
          openSubscribe={auth.openSubscribe}
        />
      )}

      {/* ===== Insufficient Credits Modal ===== */}
      {showInsufficientCreditsModal && insufficientCreditsData && (
        <InsufficientCreditsModal
          creditsNeeded={insufficientCreditsData.creditsNeeded}
          creditsAvailable={insufficientCreditsData.creditsAvailable}
          modelName={insufficientCreditsData.modelName}
          onBuyCredits={handleInsufficientCreditsBuyCredits}
          onUseOwnKey={handleInsufficientCreditsUseOwnKey}
          onClose={() => setShowInsufficientCreditsModal(false)}
        />
      )}

      {/* ===== Main Content ===== */}
      {view === 'setup' && (
        <SetupView 
          onComplete={handleSetupComplete}
        />
      )}

      {view === 'settings' && config && (
        <SettingsView 
          config={config}
          onUpdate={handleSettingsUpdate}
          onClose={() => setView('chat')}
          authState={auth.authState}
          onSignIn={handleShowLogin}
          onSignOut={handleSignOut}
          onBuyCredits={handleShowBuyCredits}
          onManageSubscription={handleManageSubscription}
          onAuthModeChange={handleAuthModeChange}
        />
      )}

      {view === 'chat' && (
        <ChatModal 
          onOpenSettings={() => setView('settings')}
          authState={auth.authState}
          authMode={config?.authMode || 'own_keys'}
          onSignInClick={handleShowLogin}
          onBuyCreditsClick={handleShowBuyCredits}
          onInsufficientCredits={handleShowInsufficientCredits}
          onRefreshCredits={auth.refreshCredits}
        />
      )}
    </div>
  );
};

export default App;
