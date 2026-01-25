// =============================================================================
// LLM PROVIDER SERVICE - nucleus-bot
// Unified interface for routing between Claude, Ollama, and Nucleus API
// Handles auth mode routing for credits/subscription vs own_keys
// =============================================================================

import { ModelInfo, OllamaStatus, ToolCall, AuthMode } from '../shared/types';
import { configService } from './config.service';
import { authService } from './auth.service';
import { CLAUDE_MODELS, OPENAI_MODELS, DEFAULT_CLAUDE_MODEL, OLLAMA_STATUS_CHECK_INTERVAL } from '../shared/constants';
import { claudeAPIService } from './claude-api.service';
import { ollamaService } from './ollama.service';
import { openaiService } from './openai.service';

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
    const config = configService.getConfig();
    const authMode: AuthMode = config.authMode || 'own_keys';

    // Route based on auth mode
    if (authMode === 'credits' || authMode === 'subscription') {
      // Route through Nucleus API (proxied mode)
      return await this.sendProxiedMessage(userMessage, conversationId, selectedModel);
    }

    // Own keys mode - use direct API calls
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
    claudeAPIService.reinitializeClient();
  }

  reinitializeOpenAIClient(): void {
    openaiService.reinitializeClient();
  }
}

// Export singleton instance
export const llmProviderService = new LLMProviderService();
