// =============================================================================
// SHARED TYPES - nucleus-bot
// =============================================================================

// -----------------------------------------------------------------------------
// Configuration Types
// -----------------------------------------------------------------------------

export interface AppConfig {
  apiKey: string | null;
  openaiApiKey: string | null;
  subscriptionActive: boolean;
  subscriptionTier: 'free' | 'basic' | 'pro' | null;
  securityMode: SecurityMode;
  allowBlockedCommandsWithConfirmation: boolean;
  theme: 'light' | 'dark' | 'system';
  globalHotkey: string;
  startOnBoot: boolean;
  showInDock: boolean;
  autoOpenCreatedFiles: boolean;
  allowScreenCapture: boolean;
  screenCaptureBlurDefault: boolean;
  screenCaptureSaveToFileDefault: boolean;
  screenCaptureConsentAt: string | null;
}

export type SecurityMode = 'autonomous' | 'confirm-risky' | 'confirm-all';

export interface UserPreferences {
  securityMode: SecurityMode;
  maxHistoryDays: number;
  autoSaveInterval: number;
}

// -----------------------------------------------------------------------------
// LLM Provider Types
// -----------------------------------------------------------------------------

export type LLMProviderType = 'claude' | 'openai' | 'ollama';

export interface ModelInfo {
  id: string;
  name: string;
  provider: LLMProviderType;
}

export interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  details?: {
    format: string;
    family: string;
    parameter_size: string;
    quantization_level: string;
  };
}

export interface OllamaStatus {
  available: boolean;
  models: ModelInfo[];
  lastChecked: string;
  error?: string;
}

// -----------------------------------------------------------------------------
// Message & Conversation Types
// -----------------------------------------------------------------------------

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  toolCalls?: ToolCall[];
  model?: ModelInfo;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed' | 'error';
  requiresConfirmation: boolean;
}

export interface ConversationFrontmatter {
  id: string;
  title: string;
  created: string;
  updated: string;
  tags: string[];
  summary: string;
}

export interface Conversation {
  frontmatter: ConversationFrontmatter;
  messages: Message[];
  filePath: string;
}

export interface ConversationIndexEntry {
  id: string;
  title: string;
  created: string;
  updated: string;
  path: string;
  tags: string[];
}

// -----------------------------------------------------------------------------
// Tool Definitions for Claude API
// -----------------------------------------------------------------------------

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description?: string;
      default?: unknown;
      enum?: string[];
    }>;
    required?: string[];
  };
}

// -----------------------------------------------------------------------------
// Bash Service Types
// -----------------------------------------------------------------------------

export interface BashValidationResult {
  valid: boolean;
  requiresConfirmation: boolean;
  reason?: string;
  riskLevel: 'safe' | 'moderate' | 'high' | 'blocked';
}

export interface BashExecutionResult {
  success: boolean;
  output: string;
  error?: string;
  command: string;
  executionTime: number;
}

// -----------------------------------------------------------------------------
// IPC Channel Types
// -----------------------------------------------------------------------------

export type IPCChannels = {
  // Messages
  'send-message': { message: string; conversationId: string; model?: ModelInfo };
  'send-message-response': { response: string; conversationId: string; toolCalls?: ToolCall[]; model?: ModelInfo };
  
  // Conversations
  'new-conversation': void;
  'new-conversation-response': { id: string; path: string };
  'load-conversation': { conversationId: string };
  'load-conversation-response': Conversation;
  'list-conversations': { limit?: number };
  'list-conversations-response': ConversationIndexEntry[];
  
  // Configuration
  'get-config': void;
  'get-config-response': AppConfig;
  'save-config': Partial<AppConfig>;
  'save-config-response': { success: boolean };
  
  // Tool confirmations
  'tool-confirmation-request': { toolCall: ToolCall; conversationId: string };
  'tool-confirmation-response': { toolCallId: string; approved: boolean };
  
  // Browser/viewer
  'open-in-browser': { conversationId: string };
  
  // Window control
  'toggle-window': void;
  'hide-window': void;
  'show-setup': void;

  // LLM Provider
  'get-available-models': void;
  'get-available-models-response': { models: ModelInfo[] };
  'get-ollama-status': void;
  'get-ollama-status-response': OllamaStatus;

  'get-prompt-suggestions': void;
  'get-prompt-suggestions-response': { suggestions: string[] };
};

// -----------------------------------------------------------------------------
// API Types
// -----------------------------------------------------------------------------

export interface ClaudeAPIRequest {
  messages: Array<{ role: 'user' | 'assistant'; content: string | ContentBlock[] }>;
  conversationId: string;
}

export interface ContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

// -----------------------------------------------------------------------------
// Subscription Types (for future monetization)
// -----------------------------------------------------------------------------

export interface SubscriptionInfo {
  active: boolean;
  tier: 'free' | 'basic' | 'pro' | null;
  expiresAt: string | null;
  messagesRemaining: number | null;
  customerId: string | null;
}

export interface SubscriptionPlans {
  basic: {
    price: number;
    messagesPerMonth: number;
    features: string[];
  };
  pro: {
    price: number;
    messagesPerMonth: number;
    features: string[];
  };
}
