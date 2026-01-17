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
  const ollamaModels = models.filter(m => m.provider === 'ollama');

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
      {showOllamaNotice && (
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

          {/* Ollama Models */}
          {ollamaModels.length > 0 && (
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
          {ollamaModels.length === 0 && ollamaStatus && !ollamaStatus.available && (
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
