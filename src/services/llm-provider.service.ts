// =============================================================================
// LLM PROVIDER SERVICE - nucleus-bot
// Unified interface for routing between Claude and Ollama providers
// =============================================================================

import { ModelInfo, OllamaStatus, ToolCall } from '../shared/types';
import { CLAUDE_MODELS, OPENAI_MODELS, DEFAULT_CLAUDE_MODEL, OLLAMA_STATUS_CHECK_INTERVAL } from '../shared/constants';
import { claudeAPIService } from './claude-api.service';
import { ollamaService } from './ollama.service';
import { openaiService } from './openai.service';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SendMessageResult {
  response: string;
  toolCalls: ToolCall[];
  conversationId: string;
  model?: ModelInfo;
}

export interface ProviderStatus {
  claude: {
    available: boolean;
    configured: boolean;
  };
  ollama: OllamaStatus;
}

// -----------------------------------------------------------------------------
// LLM Provider Service
// -----------------------------------------------------------------------------

class LLMProviderService {
  private statusCheckInterval: NodeJS.Timeout | null = null;
  private ollamaStatusListeners: Set<(status: OllamaStatus) => void> = new Set();

  constructor() {
    // Wire up tool confirmation handlers
    this.setupToolConfirmationHandlers();
  }

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------

  private setupToolConfirmationHandlers(): void {
    // Both services share the same confirmation callback
    // It will be set by main process
  }

  setToolConfirmationHandler(
    handler: (toolCall: ToolCall, conversationId: string) => void
  ): void {
    claudeAPIService.onToolConfirmationNeeded = handler;
    ollamaService.onToolConfirmationNeeded = handler;
    openaiService.onToolConfirmationNeeded = handler;
  }

  handleToolConfirmationResponse(toolCallId: string, approved: boolean): void {
    // Route to all services - only one will have the pending confirmation
    claudeAPIService.handleToolConfirmationResponse(toolCallId, approved);
    ollamaService.handleToolConfirmationResponse(toolCallId, approved);
    openaiService.handleToolConfirmationResponse(toolCallId, approved);
  }

  // ---------------------------------------------------------------------------
  // Status & Model Management
  // ---------------------------------------------------------------------------

  async getAvailableModels(): Promise<ModelInfo[]> {
    const models: ModelInfo[] = [];

    // Always add Claude models
    models.push(...CLAUDE_MODELS);

    // Add OpenAI models if configured
    const openaiModels = openaiService.getModels();
    if (openaiModels.length > 0) {
      models.push(...openaiModels);
    }

    // Add Ollama models if available
    try {
      const ollamaModels = await ollamaService.getModels();
      models.push(...ollamaModels);
    } catch (error) {
      // Ollama not available, just continue with other models
      console.log('Ollama not available:', error);
    }

    return models;
  }

  async getOllamaStatus(): Promise<OllamaStatus> {
    return await ollamaService.checkStatus();
  }

  async getProviderStatus(): Promise<ProviderStatus> {
    const ollamaStatus = await ollamaService.checkStatus();

    return {
      claude: {
        available: true, // Claude is always available if API key is set
        configured: true, // Will be checked by config service
      },
      ollama: ollamaStatus,
    };
  }

  // Start periodic Ollama status checks
  startStatusPolling(): void {
    if (this.statusCheckInterval) {
      return;
    }

    // Initial check
    this.checkAndNotifyOllamaStatus();

    // Periodic checks
    this.statusCheckInterval = setInterval(
      () => this.checkAndNotifyOllamaStatus(),
      OLLAMA_STATUS_CHECK_INTERVAL
    );
  }

  stopStatusPolling(): void {
    if (this.statusCheckInterval) {
      clearInterval(this.statusCheckInterval);
      this.statusCheckInterval = null;
    }
  }

  private async checkAndNotifyOllamaStatus(): Promise<void> {
    const status = await ollamaService.checkStatus();
    this.ollamaStatusListeners.forEach(listener => listener(status));
  }

  onOllamaStatusChange(listener: (status: OllamaStatus) => void): () => void {
    this.ollamaStatusListeners.add(listener);
    return () => {
      this.ollamaStatusListeners.delete(listener);
    };
  }

  // ---------------------------------------------------------------------------
  // Message Routing
  // ---------------------------------------------------------------------------

  async sendMessage(
    userMessage: string,
    conversationId: string,
    model?: ModelInfo
  ): Promise<SendMessageResult> {
    // Default to Claude if no model specified
    const selectedModel = model || DEFAULT_CLAUDE_MODEL;

    if (selectedModel.provider === 'ollama') {
      // Use Ollama
      const result = await ollamaService.sendMessage(
        userMessage,
        conversationId,
        selectedModel.id
      );
      return {
        ...result,
        model: selectedModel,
      };
    } else if (selectedModel.provider === 'openai') {
      // Use OpenAI
      const result = await openaiService.sendMessage(
        userMessage,
        conversationId,
        selectedModel.id
      );
      return {
        ...result,
        model: selectedModel,
      };
    } else {
      // Use Claude (default)
      const result = await claudeAPIService.sendMessage(
        userMessage,
        conversationId
      );
      return {
        ...result,
        model: selectedModel,
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Client Management
  // ---------------------------------------------------------------------------

  reinitializeClaudeClient(): void {
    claudeAPIService.reinitializeClient();
  }

  reinitializeOpenAIClient(): void {
    openaiService.reinitializeClient();
  }
}

// Export singleton instance
export const llmProviderService = new LLMProviderService();
