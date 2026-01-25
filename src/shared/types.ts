// =============================================================================
// SHARED TYPES - nucleus-bot
// =============================================================================

// -----------------------------------------------------------------------------
// Auth Mode (defined early as it's used in AppConfig)
// -----------------------------------------------------------------------------

export type AuthMode = 'credits' | 'subscription';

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
  // Auth mode: 'credits' (pay-per-use) or 'subscription' (Pro)
  authMode: AuthMode;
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
  filesRead?: string[];
  filesWritten?: string[];
  duration_ms?: number;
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
  'approve-write-file': { path: string; content: string };
  'check-for-updates': void;
  'download-update': void;
  'install-update': void;
  'update-status': { status: 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; message?: string };
  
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
// Auth Types (Supabase + Nucleus Bot)
// -----------------------------------------------------------------------------

export type SubscriptionTier = 'free' | 'credits' | 'pro';
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due' | null;

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthUser | null;
  session: AuthSession | null;
  profile: NucleusUserProfile | null;
}

export interface NucleusUserProfile {
  id: string;
  email: string;
  display_name: string | null;
  credit_balance: number;
  subscription_tier: SubscriptionTier;
  subscription_status: SubscriptionStatus;
  subscription_ends_at: string | null;
  stripe_customer_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreditPackage {
  id: string;
  name: string;
  description: string | null;
  credits: number;
  price_cents: number;
  price_display: string;
  badge: string | null;
  credits_per_dollar: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  tier: 'pro';
  description: string | null;
  price_cents: number;
  price_display: string;
  billing_period: 'monthly' | 'yearly';
  monthly_credits: number | null;
  unlimited: boolean;
  features: string[];
}

// Nucleus API Response Types
export interface NucleusChatResponse {
  response: string;
  model: string;
  credits_used: number;
  credits_remaining: number;
  tokens_input?: number;
  tokens_output?: number;
  finish_reason?: string;
}

export interface NucleusInsufficientCreditsError {
  error: string;
  code: 'INSUFFICIENT_CREDITS';
  details: {
    credits_needed: number;
    credits_available: number;
    model: string;
  };
}

// -----------------------------------------------------------------------------
// Subscription Types (Legacy - kept for backwards compatibility)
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
