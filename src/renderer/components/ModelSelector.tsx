// =============================================================================
// MODEL SELECTOR COMPONENT - nucleus-bot
// Dropdown for selecting LLM provider and model
// =============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { ModelInfo, OllamaStatus } from '../../shared/types';
import './ModelSelector.css';

interface ModelSelectorProps {
  models: ModelInfo[];
  selectedModel: ModelInfo | null;
  ollamaStatus: OllamaStatus | null;
  onSelect: (model: ModelInfo) => void;
  disabled?: boolean;
}

const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  selectedModel,
  ollamaStatus,
  onSelect,
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showOllamaNotice, setShowOllamaNotice] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Group models by provider
  const claudeModels = models.filter(m => m.provider === 'claude');
  const openaiModels = models.filter(m => m.provider === 'openai');
  const ollamaModels = models.filter(m => m.provider === 'ollama');
  const showOllama = ollamaModels.length > 0 || (ollamaStatus?.available ?? false);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Show subtle notice when Ollama becomes unavailable
  useEffect(() => {
    if (ollamaStatus && !ollamaStatus.available && ollamaModels.length === 0) {
      // Only show notice if user might have expected Ollama to be available
      const hadOllamaBefore = localStorage.getItem('hadOllama') === 'true';
      if (hadOllamaBefore) {
        setShowOllamaNotice(true);
        setTimeout(() => setShowOllamaNotice(false), 3000);
      }
    } else if (ollamaStatus?.available && ollamaModels.length > 0) {
      localStorage.setItem('hadOllama', 'true');
    }
  }, [ollamaStatus, ollamaModels.length]);

  const handleSelect = (model: ModelInfo) => {
    onSelect(model);
    setIsOpen(false);
  };

  const getProviderIcon = (provider: string) => {
    if (provider === 'claude') {
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
        </svg>
      );
    }
    if (provider === 'openai') {
      // OpenAI logo icon
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.8956zm16.5963 3.8558L13.1038 8.364l2.0201-1.1638a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.4043-.6813zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>
        </svg>
      );
    }
    // Ollama icon (llama silhouette)
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C8.5 2 6 4.5 6 7c0 1.5.5 2.5 1.5 3.5C6.5 11.5 5 13 5 15c0 3 2.5 5 5 5h4c2.5 0 5-2 5-5 0-2-1.5-3.5-2.5-4.5C17.5 9.5 18 8.5 18 7c0-2.5-2.5-5-6-5zm-2 4c.5 0 1 .5 1 1s-.5 1-1 1-1-.5-1-1 .5-1 1-1zm4 0c.5 0 1 .5 1 1s-.5 1-1 1-1-.5-1-1 .5-1 1-1z"/>
      </svg>
    );
  };

  return (
    <div className="model-selector" ref={dropdownRef}>
      <button
        className={`model-selector-btn ${isOpen ? 'open' : ''}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        title={selectedModel ? `${selectedModel.name} (${selectedModel.provider})` : 'Select model'}
      >
        {selectedModel && (
          <span className="model-icon">
            {getProviderIcon(selectedModel.provider)}
          </span>
        )}
        <span className="model-name">
          {selectedModel?.name || 'Select Model'}
        </span>
        <ChevronIcon className={isOpen ? 'rotate' : ''} />
      </button>

      {/* Subtle Ollama notice */}
      {showOllamaNotice && showOllama && (
        <div className="ollama-notice">
          Ollama not running
        </div>
      )}

      {isOpen && (
        <div className="model-dropdown">
          {/* Claude Models */}
          <div className="model-group">
            <div className="model-group-header">
              <span className="provider-icon claude">{getProviderIcon('claude')}</span>
              <span>Claude</span>
            </div>
            {claudeModels.map(model => (
              <button
                key={model.id}
                className={`model-option ${selectedModel?.id === model.id ? 'selected' : ''}`}
                onClick={() => handleSelect(model)}
              >
                <span className="model-option-name">{model.name}</span>
                {selectedModel?.id === model.id && <CheckIcon />}
              </button>
            ))}
          </div>

          {/* OpenAI Models */}
          {openaiModels.length > 0 && (
            <div className="model-group">
              <div className="model-group-header">
                <span className="provider-icon openai">{getProviderIcon('openai')}</span>
                <span>OpenAI</span>
              </div>
              {openaiModels.map(model => (
                <button
                  key={model.id}
                  className={`model-option ${selectedModel?.id === model.id ? 'selected' : ''}`}
                  onClick={() => handleSelect(model)}
                >
                  <span className="model-option-name">{model.name}</span>
                  {selectedModel?.id === model.id && <CheckIcon />}
                </button>
              ))}
            </div>
          )}

          {/* Ollama Models */}
          {showOllama && ollamaModels.length > 0 && (
            <div className="model-group">
              <div className="model-group-header">
                <span className="provider-icon ollama">{getProviderIcon('ollama')}</span>
                <span>Ollama</span>
                <span className="status-dot available" title="Ollama is running" />
              </div>
              {ollamaModels.map(model => (
                <button
                  key={model.id}
                  className={`model-option ${selectedModel?.id === model.id ? 'selected' : ''}`}
                  onClick={() => handleSelect(model)}
                >
                  <span className="model-option-name">{model.name}</span>
                  {selectedModel?.id === model.id && <CheckIcon />}
                </button>
              ))}
            </div>
          )}

          {/* Ollama not available */}
          {showOllama && ollamaModels.length === 0 && ollamaStatus && !ollamaStatus.available && (
            <div className="model-group ollama-unavailable">
              <div className="model-group-header">
                <span className="provider-icon ollama">{getProviderIcon('ollama')}</span>
                <span>Ollama</span>
                <span className="status-dot unavailable" title="Ollama not running" />
              </div>
              <div className="ollama-hint">
                Start Ollama to use local models
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Icons
const ChevronIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const CheckIcon: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export default ModelSelector;
