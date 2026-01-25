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
  const [updateStatus, setUpdateStatus] = useState<{
    status: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error';
    version?: string;
    message?: string;
  }>({ status: 'idle' });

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
        
        // Check if we need setup (invalid or missing auth mode)
        const hasApiAccess = 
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

  useEffect(() => {
    window.electronAPI.onUpdateStatus((status) => {
      setUpdateStatus((prev) => ({ ...prev, ...status }));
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
  const handleSetupContinue = () => {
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

  const handleDownloadUpdate = async () => {
    await window.electronAPI.downloadUpdate();
  };

  const handleInstallUpdate = async () => {
    await window.electronAPI.installUpdate();
  };

  const handleShowInsufficientCredits = (data: InsufficientCreditsData) => {
    setInsufficientCreditsData(data);
    setShowInsufficientCreditsModal(true);
  };

  const handleInsufficientCreditsBuyCredits = () => {
    setShowInsufficientCreditsModal(false);
    setShowBuyCreditsModal(true);
  };

  // Auth mode change
  const handleAuthModeChange = async (mode: AuthMode) => {
    await handleSettingsUpdate({ authMode: mode });
  };

  // Sign out
  const handleSignOut = async () => {
    await auth.signOut();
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
      {updateStatus.status !== 'idle' && (
        <div className={`update-banner ${updateStatus.status}`}>
          {updateStatus.status === 'available' && (
            <>
              <span>Update available {updateStatus.version ? `(${updateStatus.version})` : ''}</span>
              <button className="update-btn" onClick={handleDownloadUpdate}>
                Download
              </button>
            </>
          )}
          {updateStatus.status === 'downloading' && (
            <span>Downloading update... {updateStatus.message || ''}</span>
          )}
          {updateStatus.status === 'downloaded' && (
            <>
              <span>Update ready {updateStatus.version ? `(${updateStatus.version})` : ''}</span>
              <button className="update-btn" onClick={handleInstallUpdate}>
                Install
              </button>
            </>
          )}
          {updateStatus.status === 'error' && (
            <span>Update error: {updateStatus.message || 'Unknown error'}</span>
          )}
        </div>
      )}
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
          onClose={() => setShowInsufficientCreditsModal(false)}
        />
      )}

      {/* ===== Main Content ===== */}
      {view === 'setup' && (
        <SetupView 
          onContinue={handleSetupContinue}
          onSignIn={handleShowLogin}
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
          authMode={config?.authMode || 'credits'}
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
