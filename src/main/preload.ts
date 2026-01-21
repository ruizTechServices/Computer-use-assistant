// =============================================================================
// PRELOAD SCRIPT - nucleus-bot
// Exposes secure IPC channels to renderer
// =============================================================================

import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';
import { AppConfig, ToolCall, ModelInfo, OllamaStatus } from '../shared/types';

// Expose protected methods to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  // Messages
  sendMessage: (message: string, conversationId: string, model?: ModelInfo) =>
    ipcRenderer.invoke(IPC.SEND_MESSAGE, message, conversationId, model),
  
  // Conversations
  newConversation: () => 
    ipcRenderer.invoke(IPC.NEW_CONVERSATION),
  
  loadConversation: (conversationId: string) => 
    ipcRenderer.invoke(IPC.LOAD_CONVERSATION, conversationId),
  
  listConversations: (limit?: number) => 
    ipcRenderer.invoke(IPC.LIST_CONVERSATIONS, limit),
  
  deleteConversation: (conversationId: string) => 
    ipcRenderer.invoke(IPC.DELETE_CONVERSATION, conversationId),
  
  // Configuration
  getConfig: () => 
    ipcRenderer.invoke(IPC.GET_CONFIG),
  
  saveConfig: (updates: Partial<AppConfig>) => 
    ipcRenderer.invoke(IPC.SAVE_CONFIG, updates),
  
  // Tool confirmations
  onToolConfirmationRequest: (callback: (data: { toolCall: ToolCall; conversationId: string }) => void) => {
    ipcRenderer.on(IPC.TOOL_CONFIRM_REQUEST, (_event, data) => callback(data));
  },
  
  respondToToolConfirmation: (toolCallId: string, approved: boolean) => 
    ipcRenderer.invoke(IPC.TOOL_CONFIRM_RESPONSE, toolCallId, approved),
  
  // Browser/viewer
  openInBrowser: (conversationId: string) => 
    ipcRenderer.invoke(IPC.OPEN_IN_BROWSER, conversationId),
  
  // Window controls
  toggleWindow: () =>
    ipcRenderer.send(IPC.TOGGLE_WINDOW),

  hideWindow: () =>
    ipcRenderer.send(IPC.HIDE_WINDOW),

  showSetup: () =>
    ipcRenderer.send(IPC.SHOW_SETUP),

  // LLM Provider
  getAvailableModels: () =>
    ipcRenderer.invoke(IPC.GET_AVAILABLE_MODELS),

  getOllamaStatus: () =>
    ipcRenderer.invoke(IPC.GET_OLLAMA_STATUS),

  onOllamaStatusChange: (callback: (status: OllamaStatus) => void) => {
    ipcRenderer.on('ollama-status-change', (_event, status) => callback(status));
  },

  getPromptSuggestions: () =>
    ipcRenderer.invoke(IPC.GET_PROMPT_SUGGESTIONS),
});

// Type declaration for renderer
declare global {
  interface Window {
    electronAPI: {
      sendMessage: (message: string, conversationId: string, model?: ModelInfo) => Promise<{
        success: boolean;
        response?: string;
        toolCalls?: ToolCall[];
        conversationId?: string;
        model?: ModelInfo;
        error?: string;
      }>;
      newConversation: () => Promise<{ success: boolean; id?: string; path?: string; error?: string }>;
      loadConversation: (conversationId: string) => Promise<{ success: boolean; conversation?: unknown; error?: string }>;
      listConversations: (limit?: number) => Promise<{ success: boolean; conversations?: unknown[]; error?: string }>;
      deleteConversation: (conversationId: string) => Promise<{ success: boolean; error?: string }>;
      getConfig: () => Promise<AppConfig>;
      saveConfig: (updates: Partial<AppConfig>) => Promise<{ success: boolean; error?: string }>;
      onToolConfirmationRequest: (callback: (data: { toolCall: ToolCall; conversationId: string }) => void) => void;
      respondToToolConfirmation: (toolCallId: string, approved: boolean) => Promise<{ success: boolean }>;
      openInBrowser: (conversationId: string) => Promise<{ success: boolean; error?: string }>;
      toggleWindow: () => void;
      hideWindow: () => void;
      showSetup: () => void;
      // LLM Provider
      getAvailableModels: () => Promise<{ success: boolean; models?: ModelInfo[]; error?: string }>;
      getOllamaStatus: () => Promise<{ success: boolean; status?: OllamaStatus; error?: string }>;
      onOllamaStatusChange: (callback: (status: OllamaStatus) => void) => void;

      getPromptSuggestions: () => Promise<{ success: boolean; suggestions?: string[]; error?: string }>;
    };
  }
}
