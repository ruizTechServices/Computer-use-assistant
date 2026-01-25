// =============================================================================
// MAIN PROCESS - nucleus-bot
// Electron main process entry point
// =============================================================================

import { app, BrowserWindow, globalShortcut, ipcMain, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as fs from 'fs';
import * as path from 'path';
import { configService } from '../services/config.service';
import { filesystemService } from '../services/filesystem.service';
import { localServerService } from '../services/local-server.service';
import { llmProviderService } from '../services/llm-provider.service';
import { authService } from '../services/auth.service';
import { createTray } from './tray';
import { IPC, WINDOW_WIDTH, WINDOW_HEIGHT } from '../shared/constants';
import { ToolCall, ModelInfo } from '../shared/types';

// Handle Squirrel events for Windows installer
if (require('electron-squirrel-startup')) {
  app.quit();
}

// Declare global references
declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

let mainWindow: BrowserWindow | null = null;
let setupWindow: BrowserWindow | null = null;

// ---------------------------------------------------------------------------
// Window Management
// ---------------------------------------------------------------------------

function createMainWindow(): void {
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    x: Math.max(0, screenWidth - WINDOW_WIDTH - 20),
    y: Math.max(0, screenHeight - WINDOW_HEIGHT - 20),
    frame: true,  // Enable frame temporarily for debugging
    transparent: false,
    backgroundColor: '#1a1a2e',
    alwaysOnTop: false,  // Disable for debugging
    skipTaskbar: false,
    resizable: true,  // Allow resize for debugging
    show: false,
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

  // Show window once ready to prevent visual flash
  mainWindow.once('ready-to-show', () => {
    console.log('[DEBUG] Main window ready-to-show fired');
    mainWindow?.show();
    mainWindow?.focus();
    // Open DevTools to debug renderer (uncomment if needed)
    // mainWindow?.webContents.openDevTools();
  });
  
  // Fallback: force show after timeout if ready-to-show doesn't fire
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      console.log('[DEBUG] Fallback: forcing window show after timeout');
      mainWindow.show();
      mainWindow.focus();
    }
  }, 3000);

  // Hide when loses focus (optional - can be toggled in settings)
  mainWindow.on('blur', () => {
    // Uncomment to auto-hide on blur:
    // mainWindow?.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createSetupWindow(): void {
  setupWindow = new BrowserWindow({
    width: 500,
    height: 600,
    frame: true,
    resizable: false,
    show: false,
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load setup page (handled by renderer routing)
  setupWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY + '#/setup');

  // Show window once ready
  setupWindow.once('ready-to-show', () => {
    console.log('[DEBUG] Setup window ready-to-show fired');
    setupWindow?.show();
    setupWindow?.focus();
  });
  
  // Fallback: force show after timeout
  setTimeout(() => {
    if (setupWindow && !setupWindow.isVisible()) {
      console.log('[DEBUG] Fallback: forcing setup window show after timeout');
      setupWindow.show();
      setupWindow.focus();
    }
  }, 3000);

  setupWindow.on('closed', () => {
    setupWindow = null;
  });
}

function toggleMainWindow(): void {
  if (!mainWindow) {
    createMainWindow();
  }
  if (mainWindow) {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  }
}

function positionWindowBottomRight(): void {
  if (!mainWindow) return;
  
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
  
  mainWindow.setPosition(
    screenWidth - WINDOW_WIDTH - 20,
    screenHeight - WINDOW_HEIGHT - 20
  );
}

// ---------------------------------------------------------------------------
// IPC Handlers
// ---------------------------------------------------------------------------

function setupIPCHandlers(): void {
  // Send message to LLM (Claude, Ollama, or Nucleus API)
  ipcMain.handle(IPC.SEND_MESSAGE, async (_event, message: string, conversationId: string, model?: ModelInfo) => {
    try {
      const result = await llmProviderService.sendMessage(message, conversationId, model);
      
      // Check for error codes (e.g., INSUFFICIENT_CREDITS)
      if (result.errorCode) {
        return {
          success: false,
          error: result.errorDetails ? (result.errorDetails as { message?: string }).message || result.errorCode : result.errorCode,
          errorCode: result.errorCode,
          errorDetails: result.errorDetails,
          conversationId: result.conversationId,
          model: result.model,
        };
      }
      
      return { 
        success: true, 
        ...result,
      };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Create new conversation
  ipcMain.handle(IPC.NEW_CONVERSATION, async () => {
    try {
      const result = await filesystemService.createConversation();
      return { success: true, ...result };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Load conversation
  ipcMain.handle(IPC.LOAD_CONVERSATION, async (_event, conversationId: string) => {
    try {
      const conversation = await filesystemService.loadConversation(conversationId);
      return { success: true, conversation };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // List conversations
  ipcMain.handle(IPC.LIST_CONVERSATIONS, async (_event, limit?: number) => {
    try {
      const conversations = await filesystemService.listConversations(limit || 20);
      return { success: true, conversations };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Delete conversation
  ipcMain.handle(IPC.DELETE_CONVERSATION, async (_event, conversationId: string) => {
    try {
      const success = await filesystemService.deleteConversation(conversationId);
      return { success };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Get config
  ipcMain.handle(IPC.GET_CONFIG, () => {
    return configService.getConfig();
  });

  // Save config
  ipcMain.handle(IPC.SAVE_CONFIG, async (_event, updates: Record<string, unknown>) => {
    try {
      await configService.saveConfig(updates);
      return { success: true };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Tool confirmation response
  ipcMain.handle(IPC.TOOL_CONFIRM_RESPONSE, (_event, toolCallId: string, approved: boolean) => {
    llmProviderService.handleToolConfirmationResponse(toolCallId, approved);
    return { success: true };
  });

  // Approve write_file previews
  ipcMain.handle(IPC.APPROVE_WRITE_FILE, async (_event, filePath: string, content: string) => {
    try {
      const result = await filesystemService.writeFile(filePath, content);
      if (!result.ok) {
        return { success: false, error: result.message };
      }
      return { success: true, path: result.path };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Update IPC handlers
  ipcMain.handle(IPC.CHECK_FOR_UPDATES, async () => {
    if (!app.isPackaged) {
      return { success: false, error: 'Updates are available only in packaged builds.' };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { success: true };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle(IPC.DOWNLOAD_UPDATE, async () => {
    if (!app.isPackaged) {
      return { success: false, error: 'Updates are available only in packaged builds.' };
    }
    try {
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle(IPC.INSTALL_UPDATE, async () => {
    if (!app.isPackaged) {
      return { success: false, error: 'Updates are available only in packaged builds.' };
    }
    autoUpdater.quitAndInstall();
    return { success: true };
  });

  // Get available models (Claude + Ollama)
  ipcMain.handle(IPC.GET_AVAILABLE_MODELS, async () => {
    try {
      const models = await llmProviderService.getAvailableModels();
      return { success: true, models };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message, models: [] };
    }
  });

  // Get Ollama status
  ipcMain.handle(IPC.GET_OLLAMA_STATUS, async () => {
    try {
      const status = await llmProviderService.getOllamaStatus();
      return { success: true, status };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Open conversation in browser
  ipcMain.handle(IPC.OPEN_IN_BROWSER, async (_event, conversationId: string) => {
    try {
      const url = localServerService.getUrl(conversationId);
      await shell.openExternal(url);
      return { success: true };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle(IPC.GET_PROMPT_SUGGESTIONS, async () => {
    try {
      const suggestionsPath = app.isPackaged
        ? path.join(process.resourcesPath, 'prompt-suggestions.jsonl')
        : path.resolve(__dirname, '../../assets/prompt-suggestions.jsonl');

      if (!fs.existsSync(suggestionsPath)) {
        return { success: true, suggestions: [] };
      }

      const raw = fs.readFileSync(suggestionsPath, 'utf-8');
      const suggestions = raw
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
        .map((line) => {
          const parsed = JSON.parse(line) as unknown;
          if (typeof parsed === 'string') {
            return parsed;
          }
          if (parsed && typeof parsed === 'object' && 'text' in parsed && typeof (parsed as { text?: unknown }).text === 'string') {
            return (parsed as { text: string }).text;
          }
          return '';
        })
        .filter(Boolean);

      return { success: true, suggestions };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message, suggestions: [] };
    }
  });

  // ---------------------------------------------------------------------------
  // Auth IPC Handlers
  // ---------------------------------------------------------------------------

  // Sign in with Google
  ipcMain.handle(IPC.AUTH_SIGN_IN_GOOGLE, async () => {
    try {
      const result = await authService.signInWithGoogle();
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Sign in with email/password
  ipcMain.handle(IPC.AUTH_SIGN_IN_PASSWORD, async (_event, email: string, password: string) => {
    try {
      const result = await authService.signInWithPassword(email, password);
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Sign up
  ipcMain.handle(IPC.AUTH_SIGN_UP, async (_event, email: string, password: string) => {
    try {
      const result = await authService.signUp(email, password);
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Sign out
  ipcMain.handle(IPC.AUTH_SIGN_OUT, async () => {
    try {
      const result = await authService.signOut();
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Get auth state
  ipcMain.handle(IPC.AUTH_GET_STATE, () => {
    return authService.getAuthState();
  });

  // Refresh credits
  ipcMain.handle(IPC.AUTH_REFRESH_CREDITS, async () => {
    try {
      const balance = await authService.refreshCredits();
      return { success: true, balance };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Open buy credits (Stripe checkout)
  ipcMain.handle(IPC.AUTH_OPEN_BUY_CREDITS, async (_event, packageId: string) => {
    try {
      const result = await authService.openBuyCredits(packageId);
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Open subscription (Stripe checkout)
  ipcMain.handle(IPC.AUTH_OPEN_SUBSCRIBE, async () => {
    try {
      const result = await authService.openSubscribe();
      return result;
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message };
    }
  });

  // Get credit packages
  ipcMain.handle('auth-get-credit-packages', async () => {
    try {
      const packages = await authService.getCreditPackages();
      return { success: true, packages };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message, packages: [] };
    }
  });

  // Get subscription plans
  ipcMain.handle('auth-get-subscription-plans', async () => {
    try {
      const plans = await authService.getSubscriptionPlans();
      return { success: true, plans };
    } catch (error: unknown) {
      const err = error as Error;
      return { success: false, error: err.message, plans: [] };
    }
  });

  // Window controls
  ipcMain.on(IPC.TOGGLE_WINDOW, () => {
    toggleMainWindow();
  });

  ipcMain.on(IPC.HIDE_WINDOW, () => {
    mainWindow?.hide();
  });

  ipcMain.on(IPC.SHOW_SETUP, () => {
    if (!setupWindow) {
      createSetupWindow();
    }
    setupWindow?.show();
  });
}

// Setup tool confirmation callback
function setupToolConfirmationHandler(): void {
  llmProviderService.setToolConfirmationHandler((toolCall: ToolCall, conversationId: string) => {
    // Send to renderer for user confirmation
    mainWindow?.webContents.send(IPC.TOOL_CONFIRM_REQUEST, { toolCall, conversationId });
  });
}

// Setup auth state change notifications
function setupAuthStateNotifications(): void {
  authService.onAuthStateChange((state) => {
    // Notify renderer of auth state changes
    mainWindow?.webContents.send(IPC.AUTH_STATE_CHANGE, state);
  });
}

// Setup Ollama status change notifications
function setupOllamaStatusNotifications(): void {
  llmProviderService.onOllamaStatusChange((status) => {
    // Notify renderer of Ollama status changes
    mainWindow?.webContents.send('ollama-status-change', status);
  });

  // Start polling for Ollama status
  llmProviderService.startStatusPolling();
}

// ---------------------------------------------------------------------------
// App Lifecycle
// ---------------------------------------------------------------------------

async function initializeApp(): Promise<void> {
  console.log('[DEBUG] initializeApp starting...');
  
  // Initialize services
  await configService.initialize();
  console.log('[DEBUG] Config initialized');
  await localServerService.start();

  // Setup IPC
  setupIPCHandlers();
  setupAutoUpdates();
  setupToolConfirmationHandler();
  setupAuthStateNotifications();
  setupOllamaStatusNotifications();

  // Create tray
  createTray(toggleMainWindow);
  console.log('[DEBUG] Tray created');

  // Register global shortcut
  if (!app.isReady()) {
    await app.whenReady();
  }
  const hotkey = configService.getConfig().globalHotkey;
  const registered = globalShortcut.register(hotkey, toggleMainWindow);
  if (!registered) {
    console.error('Failed to register global shortcut:', hotkey);
  }

  // Check if setup is needed
  const needsSetup = configService.needsSetup();
  console.log('[DEBUG] needsSetup:', needsSetup);
  
  if (needsSetup) {
    console.log('[DEBUG] Creating setup window...');
    createSetupWindow();
  } else {
    console.log('[DEBUG] Creating main window...');
    createMainWindow();
    // Window will show itself via ready-to-show event
  }
}

function setupAutoUpdates(): void {
  autoUpdater.autoDownload = false;

  autoUpdater.on('update-available', (info) => {
    mainWindow?.webContents.send(IPC.UPDATE_STATUS, {
      status: 'available',
      version: info.version,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    mainWindow?.webContents.send(IPC.UPDATE_STATUS, {
      status: 'downloading',
      version: progress.version,
      message: `${Math.round(progress.percent)}%`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    mainWindow?.webContents.send(IPC.UPDATE_STATUS, {
      status: 'downloaded',
      version: info.version,
    });
  });

  autoUpdater.on('error', (err) => {
    mainWindow?.webContents.send(IPC.UPDATE_STATUS, {
      status: 'error',
      message: err.message,
    });
  });

  if (app.isPackaged) {
    autoUpdater.checkForUpdates().catch((error) => {
      console.error('Auto update check failed:', error);
    });
  }
}

// App ready
app.whenReady().then(initializeApp);

// macOS: Re-create window when dock icon is clicked
app.on('activate', () => {
  if (mainWindow === null) {
    createMainWindow();
  }
  mainWindow?.show();
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  // Keep running in tray
  // if (process.platform !== 'darwin') {
  //   app.quit();
  // }
});

// Cleanup before quit
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  localServerService.stop();
});

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}
