// =============================================================================
// LLM PROVIDER SERVICE - nucleus-bot
// Unified interface for routing between Claude, Ollama, and Nucleus API
// Handles auth mode routing for credits/subscription
// =============================================================================

import { ModelInfo, OllamaStatus, ToolCall } from '../shared/types';
import { authService } from './auth.service';
import { CLAUDE_MODELS, OPENAI_MODELS, DEFAULT_CLAUDE_MODEL, OLLAMA_STATUS_CHECK_INTERVAL } from '../shared/constants';
import { filesystemService } from './filesystem.service';
import { toolLogger } from './tool-logger.service';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

// Nucleus API base URL
const NUCLEUS_API_BASE = 'https://luis-ruiz.com/api/nucleus';

export interface SendMessageResult {
  response: string;
  toolCalls: ToolCall[];
  conversationId: string;
  model?: ModelInfo;
  errorCode?: string;         // e.g., 'INSUFFICIENT_CREDITS'
  errorDetails?: unknown;     // Additional error details
  creditsUsed?: number;       // Credits consumed by this message
  creditsRemaining?: number;  // Credits remaining after message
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
    // Tool confirmations are only relevant for local tool execution
    // (LLM calls are proxied through Nucleus API)
  }

  handleToolConfirmationResponse(toolCallId: string, approved: boolean): void {
    // No-op for proxied mode
  }

  // ---------------------------------------------------------------------------
  // Status & Model Management
  // ---------------------------------------------------------------------------

  async getAvailableModels(): Promise<ModelInfo[]> {
    return [...CLAUDE_MODELS, ...OPENAI_MODELS];
  }

  async getOllamaStatus(): Promise<OllamaStatus> {
    return {
      available: false,
      models: [],
      lastChecked: new Date().toISOString(),
      error: 'Ollama disabled in proxied mode',
    };
  }

  async getProviderStatus(): Promise<ProviderStatus> {
    const ollamaStatus = await this.getOllamaStatus();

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
    const status = await this.getOllamaStatus();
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
    const selectedModel = model || DEFAULT_CLAUDE_MODEL;
    return await this.sendProxiedMessage(userMessage, conversationId, selectedModel);
  }

  // ---------------------------------------------------------------------------
  // Proxied Message (Credits/Subscription Mode)
  // ---------------------------------------------------------------------------

  private async sendProxiedMessage(
    userMessage: string,
    conversationId: string,
    model: ModelInfo
  ): Promise<SendMessageResult> {
    const accessToken = authService.getAccessToken();

    if (!accessToken) {
      return {
        response: '',
        toolCalls: [],
        conversationId,
        model,
        errorCode: 'NOT_AUTHENTICATED',
        errorDetails: { message: 'Please sign in to use credits mode' },
      };
    }

    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/llm/chat`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: model.id,
          messages: [{ role: 'user', content: userMessage }],
          conversation_id: conversationId,
          max_tokens: 4096,
          temperature: 0.7,
        }),
      });

      const data = await response.json();

      // Handle insufficient credits (HTTP 402)
      if (response.status === 402) {
        console.log('[LLMProvider] Insufficient credits:', data);
        toolLogger.logAgentTurn({
          timestamp: new Date().toISOString(),
          conversation_id: conversationId,
          model_id: model.id,
          provider: model.provider,
          user_message: userMessage,
          response: '',
          error_code: 'INSUFFICIENT_CREDITS',
          credits_used: data.details?.credits_needed,
          credits_remaining: data.details?.credits_available,
        });
        return {
          response: '',
          toolCalls: [],
          conversationId,
          model,
          errorCode: 'INSUFFICIENT_CREDITS',
          errorDetails: {
            credits_needed: data.details?.credits_needed || 1,
            credits_available: data.details?.credits_available || 0,
            model: data.details?.model || model.id,
          },
        };
      }

      // Handle other errors
      if (!response.ok) {
        console.error('[LLMProvider] Nucleus API error:', data);
        toolLogger.logAgentTurn({
          timestamp: new Date().toISOString(),
          conversation_id: conversationId,
          model_id: model.id,
          provider: model.provider,
          user_message: userMessage,
          response: '',
          error_code: data.code || 'API_ERROR',
        });
        return {
          response: '',
          toolCalls: [],
          conversationId,
          model,
          errorCode: data.code || 'API_ERROR',
          errorDetails: { message: data.error || 'Unknown error' },
        };
      }

      // Success - return response with credit info
      console.log('[LLMProvider] Nucleus response received, credits used:', data.credits_used);
      await filesystemService.saveConversation(conversationId, {
        user: userMessage,
        assistant: data.response || '',
        toolCalls: [],
      });

      toolLogger.logAgentTurn({
        timestamp: new Date().toISOString(),
        conversation_id: conversationId,
        model_id: model.id,
        provider: model.provider,
        user_message: userMessage,
        response: data.response || '',
        credits_used: data.credits_used,
        credits_remaining: data.credits_remaining,
      });
      return {
        response: data.response || '',
        toolCalls: [], // Proxied API doesn't support tool calls yet
        conversationId,
        model,
        creditsUsed: data.credits_used,
        creditsRemaining: data.credits_remaining,
      };
    } catch (error) {
      console.error('[LLMProvider] Network error:', error);
      toolLogger.logAgentTurn({
        timestamp: new Date().toISOString(),
        conversation_id: conversationId,
        model_id: model.id,
        provider: model.provider,
        user_message: userMessage,
        response: '',
        error_code: 'NETWORK_ERROR',
      });
      return {
        response: '',
        toolCalls: [],
        conversationId,
        model,
        errorCode: 'NETWORK_ERROR',
        errorDetails: { message: (error as Error).message },
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Client Management
  // ---------------------------------------------------------------------------

  reinitializeClaudeClient(): void {
    // No-op for proxied mode
  }

  reinitializeOpenAIClient(): void {
    // No-op for proxied mode
  }
}

// Export singleton instance
export const llmProviderService = new LLMProviderService();
