// =============================================================================
// PRELOAD SCRIPT - nucleus-bot
// Exposes secure IPC channels to renderer
// =============================================================================

import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';
import { 
  AppConfig, 
  ToolCall, 
  ModelInfo, 
  OllamaStatus, 
  AuthState,
  CreditPackage,
  SubscriptionPlan
} from '../shared/types';

// Expose protected methods to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  // ---------------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------------
  sendMessage: (message: string, conversationId: string, model?: ModelInfo) =>
    ipcRenderer.invoke(IPC.SEND_MESSAGE, message, conversationId, model),
  
  // ---------------------------------------------------------------------------
  // Conversations
  // ---------------------------------------------------------------------------
  newConversation: () => 
    ipcRenderer.invoke(IPC.NEW_CONVERSATION),
  
  loadConversation: (conversationId: string) => 
    ipcRenderer.invoke(IPC.LOAD_CONVERSATION, conversationId),
  
  listConversations: (limit?: number) => 
    ipcRenderer.invoke(IPC.LIST_CONVERSATIONS, limit),
  
  deleteConversation: (conversationId: string) => 
    ipcRenderer.invoke(IPC.DELETE_CONVERSATION, conversationId),
  
  // ---------------------------------------------------------------------------
  // Configuration
  // ---------------------------------------------------------------------------
  getConfig: () => 
    ipcRenderer.invoke(IPC.GET_CONFIG),
  
  saveConfig: (updates: Partial<AppConfig>) => 
    ipcRenderer.invoke(IPC.SAVE_CONFIG, updates),
  
  // ---------------------------------------------------------------------------
  // Tool confirmations
  // ---------------------------------------------------------------------------
  onToolConfirmationRequest: (callback: (data: { toolCall: ToolCall; conversationId: string }) => void) => {
    ipcRenderer.on(IPC.TOOL_CONFIRM_REQUEST, (_event, data) => callback(data));
  },
  
  respondToToolConfirmation: (toolCallId: string, approved: boolean) => 
    ipcRenderer.invoke(IPC.TOOL_CONFIRM_RESPONSE, toolCallId, approved),

  approveWriteFile: (path: string, content: string) =>
    ipcRenderer.invoke(IPC.APPROVE_WRITE_FILE, path, content),

  checkForUpdates: () =>
    ipcRenderer.invoke(IPC.CHECK_FOR_UPDATES),

  downloadUpdate: () =>
    ipcRenderer.invoke(IPC.DOWNLOAD_UPDATE),

  installUpdate: () =>
    ipcRenderer.invoke(IPC.INSTALL_UPDATE),

  onUpdateStatus: (callback: (status: { status: 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; message?: string }) => void) => {
    ipcRenderer.on(IPC.UPDATE_STATUS, (_event, status) => callback(status));
  },
  
  // ---------------------------------------------------------------------------
  // Browser/viewer
  // ---------------------------------------------------------------------------
  openInBrowser: (conversationId: string) => 
    ipcRenderer.invoke(IPC.OPEN_IN_BROWSER, conversationId),
  
  // ---------------------------------------------------------------------------
  // Window controls
  // ---------------------------------------------------------------------------
  toggleWindow: () =>
    ipcRenderer.send(IPC.TOGGLE_WINDOW),

  hideWindow: () =>
    ipcRenderer.send(IPC.HIDE_WINDOW),

  showSetup: () =>
    ipcRenderer.send(IPC.SHOW_SETUP),

  // ---------------------------------------------------------------------------
  // LLM Provider
  // ---------------------------------------------------------------------------
  getAvailableModels: () =>
    ipcRenderer.invoke(IPC.GET_AVAILABLE_MODELS),

  getOllamaStatus: () =>
    ipcRenderer.invoke(IPC.GET_OLLAMA_STATUS),

  onOllamaStatusChange: (callback: (status: OllamaStatus) => void) => {
    ipcRenderer.on('ollama-status-change', (_event, status) => callback(status));
  },

  getPromptSuggestions: () =>
    ipcRenderer.invoke(IPC.GET_PROMPT_SUGGESTIONS),

  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------
  
  // Sign in with Google OAuth
  signInWithGoogle: () =>
    ipcRenderer.invoke(IPC.AUTH_SIGN_IN_GOOGLE),

  // Sign in with email/password
  signInWithPassword: (email: string, password: string) =>
    ipcRenderer.invoke(IPC.AUTH_SIGN_IN_PASSWORD, email, password),

  // Sign up with email/password
  signUp: (email: string, password: string) =>
    ipcRenderer.invoke(IPC.AUTH_SIGN_UP, email, password),

  // Sign out
  signOut: () =>
    ipcRenderer.invoke(IPC.AUTH_SIGN_OUT),

  // Get current auth state
  getAuthState: () =>
    ipcRenderer.invoke(IPC.AUTH_GET_STATE),

  // Listen for auth state changes
  onAuthStateChange: (callback: (state: AuthState) => void) => {
    ipcRenderer.on(IPC.AUTH_STATE_CHANGE, (_event, state) => callback(state));
  },

  // Refresh credit balance
  refreshCredits: () =>
    ipcRenderer.invoke(IPC.AUTH_REFRESH_CREDITS),

  // Get available credit packages
  getCreditPackages: () =>
    ipcRenderer.invoke('auth-get-credit-packages'),

  // Get subscription plans
  getSubscriptionPlans: () =>
    ipcRenderer.invoke('auth-get-subscription-plans'),

  // Open Stripe checkout to buy credits
  openBuyCredits: (packageId: string) =>
    ipcRenderer.invoke(IPC.AUTH_OPEN_BUY_CREDITS, packageId),

  // Open Stripe checkout to subscribe
  openSubscribe: () =>
    ipcRenderer.invoke(IPC.AUTH_OPEN_SUBSCRIBE),
});

// Type declaration for renderer
declare global {
  interface Window {
    electronAPI: {
      // Messages
      sendMessage: (message: string, conversationId: string, model?: ModelInfo) => Promise<{
        success: boolean;
        response?: string;
        toolCalls?: ToolCall[];
        conversationId?: string;
        model?: ModelInfo;
        error?: string;
        errorCode?: string; // e.g., 'INSUFFICIENT_CREDITS'
        errorDetails?: unknown; // Additional error details
      }>;
      
      // Conversations
      newConversation: () => Promise<{ success: boolean; id?: string; path?: string; error?: string }>;
      loadConversation: (conversationId: string) => Promise<{ success: boolean; conversation?: unknown; error?: string }>;
      listConversations: (limit?: number) => Promise<{ success: boolean; conversations?: unknown[]; error?: string }>;
      deleteConversation: (conversationId: string) => Promise<{ success: boolean; error?: string }>;
      
      // Config
      getConfig: () => Promise<AppConfig>;
      saveConfig: (updates: Partial<AppConfig>) => Promise<{ success: boolean; error?: string }>;
      
      // Tools
      onToolConfirmationRequest: (callback: (data: { toolCall: ToolCall; conversationId: string }) => void) => void;
      respondToToolConfirmation: (toolCallId: string, approved: boolean) => Promise<{ success: boolean }>;
      approveWriteFile: (path: string, content: string) => Promise<{ success: boolean; path?: string; error?: string }>;
      checkForUpdates: () => Promise<{ success: boolean; error?: string }>;
      downloadUpdate: () => Promise<{ success: boolean; error?: string }>;
      installUpdate: () => Promise<{ success: boolean; error?: string }>;
      onUpdateStatus: (callback: (status: { status: 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; message?: string }) => void) => void;
      
      // Browser
      openInBrowser: (conversationId: string) => Promise<{ success: boolean; error?: string }>;
      
      // Window
      toggleWindow: () => void;
      hideWindow: () => void;
      showSetup: () => void;
      
      // LLM Provider
      getAvailableModels: () => Promise<{ success: boolean; models?: ModelInfo[]; error?: string }>;
      getOllamaStatus: () => Promise<{ success: boolean; status?: OllamaStatus; error?: string }>;
      onOllamaStatusChange: (callback: (status: OllamaStatus) => void) => void;
      getPromptSuggestions: () => Promise<{ success: boolean; suggestions?: string[]; error?: string }>;
      
      // Authentication
      signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
      signInWithPassword: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
      signUp: (email: string, password: string) => Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }>;
      signOut: () => Promise<{ success: boolean; error?: string }>;
      getAuthState: () => Promise<AuthState>;
      onAuthStateChange: (callback: (state: AuthState) => void) => void;
      refreshCredits: () => Promise<{ success: boolean; balance?: number; error?: string }>;
      getCreditPackages: () => Promise<{ success: boolean; packages?: CreditPackage[]; error?: string }>;
      getSubscriptionPlans: () => Promise<{ success: boolean; plans?: SubscriptionPlan[]; error?: string }>;
      openBuyCredits: (packageId: string) => Promise<{ success: boolean; error?: string }>;
      openSubscribe: () => Promise<{ success: boolean; error?: string }>;
    };
  }
}
