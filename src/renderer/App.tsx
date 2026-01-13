// =============================================================================
// APP COMPONENT - gio-assistant
// Main application component with view routing
// =============================================================================

import React, { useState, useEffect } from 'react';
import ChatModal from './components/ChatModal';
import SetupView from './components/SetupView';
import SettingsView from './components/SettingsView';
import { AppConfig, ToolCall } from '../shared/types';
import './styles/App.css';

type View = 'chat' | 'setup' | 'settings';

const App: React.FC = () => {
  const [view, setView] = useState<View>('chat');
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    toolCall: ToolCall;
    conversationId: string;
  } | null>(null);

  // Load initial config
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const loadedConfig = await window.electronAPI.getConfig();
        setConfig(loadedConfig);
        
        // Check if we need setup (no API key)
        if (!loadedConfig.apiKey && !loadedConfig.subscriptionActive) {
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

  // Listen for tool confirmation requests
  useEffect(() => {
    window.electronAPI.onToolConfirmationRequest((data) => {
      setPendingConfirmation(data);
    });
  }, []);

  // Handle tool confirmation response
  const handleToolConfirmation = async (approved: boolean) => {
    if (!pendingConfirmation) return;
    
    await window.electronAPI.respondToToolConfirmation(
      pendingConfirmation.toolCall.id,
      approved
    );
    setPendingConfirmation(null);
  };

  // Handle setup completion
  const handleSetupComplete = async (apiKey: string) => {
    await window.electronAPI.saveConfig({ apiKey });
    const newConfig = await window.electronAPI.getConfig();
    setConfig(newConfig);
    setView('chat');
  };

  // Handle settings update
  const handleSettingsUpdate = async (updates: Partial<AppConfig>) => {
    await window.electronAPI.saveConfig(updates);
    const newConfig = await window.electronAPI.getConfig();
    setConfig(newConfig);
  };

  if (loading) {
    return (
      <div className="app loading">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="app">
      {/* Tool Confirmation Dialog */}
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

      {/* Main Content */}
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
        />
      )}

      {view === 'chat' && (
        <ChatModal 
          onOpenSettings={() => setView('settings')}
        />
      )}
    </div>
  );
};

export default App;
