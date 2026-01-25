// =============================================================================
// CHAT MODAL COMPONENT - nucleus-bot
// Main chat interface with credit display integration
// =============================================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import MessageBubble from './MessageBubble';
import TypingIndicator from './TypingIndicator';
import ModelSelector from './ModelSelector';
import CreditDisplay from './CreditDisplay';
import { 
  Message, 
  ToolCall, 
  ModelInfo, 
  OllamaStatus, 
  AuthState, 
  AuthMode,
  NucleusInsufficientCreditsError 
} from '../../shared/types';
import './ChatModal.css';

// Data for insufficient credits modal
interface InsufficientCreditsData {
  creditsNeeded: number;
  creditsAvailable: number;
  modelName: string;
}

interface ChatModalProps {
  onOpenSettings: () => void;
  // Auth integration
  authState: AuthState;
  authMode: AuthMode;
  onSignInClick: () => void;
  onBuyCreditsClick: () => void;
  onInsufficientCredits: (data: InsufficientCreditsData) => void;
  onRefreshCredits: () => void;
}

const ChatModal: React.FC<ChatModalProps> = ({ 
  onOpenSettings,
  authState,
  authMode,
  onSignInClick,
  onBuyCreditsClick,
  onInsufficientCredits,
  onRefreshCredits,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [promptSuggestions, setPromptSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [recentConversations, setRecentConversations] = useState<Array<{
    id: string;
    title: string;
    updated: string;
  }>>([]);

  // Model selection state
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelInfo | null>(null);
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Initialize conversation
  useEffect(() => {
    const initConversation = async () => {
      const result = await window.electronAPI.newConversation();
      if (result.success && result.id) {
        setConversationId(result.id);
      }
    };
    initConversation();
  }, []);

  // Fetch available models on mount
  useEffect(() => {
    const fetchModels = async () => {
      const result = await window.electronAPI.getAvailableModels();
      if (result.success && result.models) {
        setAvailableModels(result.models);
        // Set default model if not already selected
        if (!selectedModel && result.models.length > 0) {
          // Default to first Claude model
          const defaultModel = result.models.find(m => m.provider === 'claude') || result.models[0];
          setSelectedModel(defaultModel);
        }
      }
    };
    fetchModels();

    // Also fetch initial Ollama status
    const fetchOllamaStatus = async () => {
      const result = await window.electronAPI.getOllamaStatus();
      if (result.success && result.status) {
        setOllamaStatus(result.status);
      }
    };
    fetchOllamaStatus();
  }, []);

  // Listen for Ollama status changes
  useEffect(() => {
    window.electronAPI.onOllamaStatusChange((status) => {
      setOllamaStatus(status);
      // Refresh model list when Ollama status changes
      const fetchModels = async () => {
        const result = await window.electronAPI.getAvailableModels();
        if (result.success && result.models) {
          setAvailableModels(result.models);
          // If selected model is Ollama and Ollama is no longer available, switch to Claude
          if (selectedModel?.provider === 'ollama' && !status.available) {
            const claudeModel = result.models.find(m => m.provider === 'claude');
            if (claudeModel) {
              setSelectedModel(claudeModel);
            }
          }
        }
      };
      fetchModels();
    });
  }, [selectedModel]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Load prompt suggestions on mount
  useEffect(() => {
    const loadSuggestions = async () => {
      try {
        const result = await window.electronAPI.getPromptSuggestions();
        if (result.success && result.suggestions) {
          setPromptSuggestions(result.suggestions);
        }
      } catch {
        setPromptSuggestions([]);
      }
    };
    loadSuggestions();
  }, []);

  // Close suggestions when clicking outside
  useEffect(() => {
    const onDocumentMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (inputRef.current?.contains(target)) return;
      if (suggestionsRef.current?.contains(target)) return;
      setShowSuggestions(false);
    };

    document.addEventListener('mousedown', onDocumentMouseDown);
    return () => {
      document.removeEventListener('mousedown', onDocumentMouseDown);
    };
  }, []);

  const filteredSuggestions = promptSuggestions
    .filter(s => s.toLowerCase().includes(inputValue.trim().toLowerCase()))
    .slice(0, 8);

  // Load recent conversations
  const loadRecentConversations = useCallback(async () => {
    const result = await window.electronAPI.listConversations(10);
    if (result.success && result.conversations) {
      setRecentConversations(result.conversations as Array<{
        id: string;
        title: string;
        updated: string;
      }>);
    }
  }, []);

  // Handle sending message
  const handleSend = async () => {
    if (!inputValue.trim() || isLoading || !conversationId) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    setIsLoading(true);

    // Optimistically add user message
    const userMsgObj: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsgObj]);

    try {
      // Pass selected model to sendMessage
      const result = await window.electronAPI.sendMessage(
        userMessage,
        conversationId,
        selectedModel || undefined
      );

      if (result.success && result.response) {
        const assistantMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: result.response,
          timestamp: new Date().toISOString(),
          toolCalls: result.toolCalls,
          model: result.model,
        };
        setMessages(prev => [...prev, assistantMsg]);
        
        // Refresh credits after successful message (if using credits mode)
        if (authMode === 'credits' && authState.isAuthenticated) {
          onRefreshCredits();
        }
      } else if (result.errorCode === 'INSUFFICIENT_CREDITS') {
        // Handle insufficient credits error (402)
        const errorDetails = result.errorDetails as NucleusInsufficientCreditsError['details'];
        onInsufficientCredits({
          creditsNeeded: errorDetails?.credits_needed || 1,
          creditsAvailable: errorDetails?.credits_available || 0,
          modelName: errorDetails?.model || selectedModel?.name || 'Unknown Model',
        });
        
        // Remove the optimistic user message since it wasn't sent
        setMessages(prev => prev.filter(m => m.id !== userMsgObj.id));
      } else {
        // Other error response
        const errorMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `Error: ${result.error || 'Unknown error occurred'}`,
          timestamp: new Date().toISOString(),
        };
        setMessages(prev => [...prev, errorMsg]);
      }
    } catch (error: unknown) {
      const err = error as Error;
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Error: ${err.message}`,
        timestamp: new Date().toISOString(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  // Handle key press
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && filteredSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestionIndex((prev) => Math.min(prev + 1, filteredSuggestions.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestionIndex((prev) => Math.max(prev - 1, 0));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSuggestions(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const selection = filteredSuggestions[activeSuggestionIndex];
        if (selection) {
          setInputValue(selection);
          setShowSuggestions(false);
          requestAnimationFrame(() => inputRef.current?.focus());
        }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const selection = filteredSuggestions[activeSuggestionIndex];
        if (selection) {
          setInputValue(selection);
          setShowSuggestions(false);
          requestAnimationFrame(() => inputRef.current?.focus());
        } else {
          handleSend();
        }
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSuggestionSelect = (text: string) => {
    setInputValue(text);
    setShowSuggestions(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  // Start new conversation
  const handleNewConversation = async () => {
    const result = await window.electronAPI.newConversation();
    if (result.success && result.id) {
      setConversationId(result.id);
      setMessages([]);
      setShowHistory(false);
    }
  };

  // Load existing conversation
  const handleLoadConversation = async (id: string) => {
    const result = await window.electronAPI.loadConversation(id);
    if (result.success && result.conversation) {
      const conv = result.conversation as { 
        frontmatter: { id: string };
        messages: Message[];
      };
      setConversationId(conv.frontmatter.id);
      setMessages(conv.messages);
      setShowHistory(false);
    }
  };

  // Delete conversation
  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation(); // Prevent triggering the load conversation
    
    const result = await window.electronAPI.deleteConversation(id);
    if (result.success) {
      // Refresh the conversation list
      await loadRecentConversations();
      
      // If we deleted the current conversation, start a new one
      if (id === conversationId) {
        await handleNewConversation();
      }
    }
  };

  // Open in browser
  const handleOpenInBrowser = async () => {
    if (!conversationId) return;
    await window.electronAPI.openInBrowser(conversationId);
  };

  // Hide window
  const handleHide = () => {
    window.electronAPI.hideWindow();
  };

  // Toggle history sidebar
  const toggleHistory = async () => {
    if (!showHistory) {
      await loadRecentConversations();
    }
    setShowHistory(!showHistory);
  };

  // Should show credit display? Only in credits mode
  const showCreditDisplay = authMode === 'credits' || authMode === 'subscription';

  return (
    <div className="chat-modal">
      {/* Header */}
      <div className="chat-header drag-region">
        <div className="header-left no-drag">
          <button
            className="icon-btn"
            onClick={toggleHistory}
            title="History"
          >
            <HistoryIcon />
          </button>
          <button
            className="icon-btn"
            onClick={handleNewConversation}
            title="New Chat"
          >
            <PlusIcon />
          </button>
        </div>

        <div className="header-center no-drag">
          <ModelSelector
            models={availableModels}
            selectedModel={selectedModel}
            ollamaStatus={ollamaStatus}
            onSelect={setSelectedModel}
            disabled={isLoading}
          />
        </div>

        <div className="header-right no-drag">
          {/* Credit Display - show when using credits/subscription mode */}
          {showCreditDisplay && (
            <CreditDisplay
              authState={authState}
              onSignInClick={onSignInClick}
              onBuyCreditsClick={onBuyCreditsClick}
              onRefresh={onRefreshCredits}
            />
          )}
          
          <button 
            className="icon-btn"
            onClick={handleOpenInBrowser}
            title="Open in Browser"
            disabled={!conversationId}
          >
            <ExternalIcon />
          </button>
          <button 
            className="icon-btn"
            onClick={onOpenSettings}
            title="Settings"
          >
            <SettingsIcon />
          </button>
          <button 
            className="icon-btn close-btn"
            onClick={handleHide}
            title="Hide"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      {/* History Sidebar */}
      {showHistory && (
        <div className="history-sidebar">
          <div className="history-header">
            <span>Recent Chats</span>
            <button className="icon-btn small" onClick={() => setShowHistory(false)}>
              <CloseIcon />
            </button>
          </div>
          <div className="history-list">
            {recentConversations.map(conv => (
              <div
                key={conv.id}
                className={`history-item ${conv.id === conversationId ? 'active' : ''}`}
                onClick={() => handleLoadConversation(conv.id)}
              >
                <div className="history-item-content">
                  <span className="history-title">{conv.title}</span>
                  <span className="history-date">
                    {new Date(conv.updated).toLocaleDateString()}
                  </span>
                </div>
                <button
                  className="history-delete-btn"
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  title="Delete conversation"
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
            {recentConversations.length === 0 && (
              <p className="history-empty">No conversations yet</p>
            )}
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div className="messages-container">
        {messages.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">👋</div>
            <p>Hey! How can I help?</p>
            <span className="empty-hint">
              I can search files, open apps, and access your chat history.
            </span>
          </div>
        ) : (
          messages.map(msg => (
            <MessageBubble key={msg.id} message={msg} />
          ))
        )}
        
        {isLoading && <TypingIndicator />}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="input-container">
        {showSuggestions && filteredSuggestions.length > 0 && (
          <div className="suggestions" ref={suggestionsRef}>
            {filteredSuggestions.map((s, idx) => (
              <button
                key={`${s}-${idx}`}
                type="button"
                className={`suggestion-item ${idx === activeSuggestionIndex ? 'active' : ''}`}
                onMouseEnter={() => setActiveSuggestionIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSuggestionSelect(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={e => {
            const next = e.target.value;
            setInputValue(next);
            setActiveSuggestionIndex(0);
            setShowSuggestions(next.trim().length > 0);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (inputValue.trim().length > 0) {
              setShowSuggestions(true);
            }
          }}
          placeholder="Message"
          disabled={isLoading || !conversationId}
          className="message-input"
        />
        <button 
          className="send-btn"
          onClick={handleSend}
          disabled={!inputValue.trim() || isLoading || !conversationId}
        >
          <SendIcon />
        </button>
      </div>
    </div>
  );
};

// Icons
const HistoryIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const ExternalIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

const CloseIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const SendIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);

const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

export default ChatModal;
