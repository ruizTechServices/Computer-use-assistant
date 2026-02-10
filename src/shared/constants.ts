// =============================================================================
// SHARED CONSTANTS - nucleus-bot
// =============================================================================

import * as path from 'path';
import * as os from 'os';

// -----------------------------------------------------------------------------
// Paths
// -----------------------------------------------------------------------------

export const APP_NAME = 'nucleus-bot';
export const BASE_PATH = path.join(os.homedir(), `.${APP_NAME}`);
export const CHATS_PATH = path.join(BASE_PATH, 'chats');
export const INDEX_PATH = path.join(BASE_PATH, 'index');
export const LOGS_PATH = path.join(BASE_PATH, 'logs');
export const CONFIG_PATH = path.join(BASE_PATH, 'config.json');
export const ARTIFACTS_PATH = path.join(BASE_PATH, 'artifacts');
export const MEMORY_PATH = path.join(BASE_PATH, 'memory');
export const SCRATCH_PATH = path.join(BASE_PATH, 'scratch');

// -----------------------------------------------------------------------------
// Default Configuration
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  apiKey: null,
  openaiApiKey: null,
  subscriptionActive: false,
  subscriptionTier: null,
  securityMode: 'confirm-risky' as const,
  allowBlockedCommandsWithConfirmation: false,
  theme: 'system' as const,
  globalHotkey: 'CommandOrControl+Shift+Space',
  startOnBoot: false,
  showInDock: false,
  autoOpenCreatedFiles: false,
  allowScreenCapture: false,
  screenCaptureBlurDefault: false,
  screenCaptureSaveToFileDefault: false,
  screenCaptureConsentAt: null,
  authMode: 'credits' as const, // 'credits' | 'subscription'
};

// -----------------------------------------------------------------------------
// Security - Command Classifications
// -----------------------------------------------------------------------------

// Commands that are always safe to execute without confirmation
export const SAFE_COMMANDS = [
  'ls', 'cat', 'head', 'tail', 'grep', 'find', 'wc',
  'pwd', 'whoami', 'date', 'echo', 'which', 'file',
  'stat', 'du', 'df', 'uname', 'hostname',
  'sort', 'uniq', 'cut', 'tr', 'sed', 'awk',
  'diff', 'comm', 'join', 'paste',
  'basename', 'dirname', 'realpath',
  // Windows equivalents
  'dir',    // Windows equivalent of ls
  'type',   // Windows equivalent of cat
  'cls',
  'ver',
  'where',
  'whoami',
  'hostname',
  'systeminfo',
];

// Commands that require confirmation in 'confirm-risky' mode
export const MODERATE_RISK_COMMANDS = [
  'open', 'xdg-open', 'start',  // Opening apps
  'curl', 'wget',                // Network requests
  'cp', 'mv', 'mkdir',           // File operations
  'touch', 'ln',                 // File creation
  'chmod', 'chown',              // Permission changes
  'ps', 'kill', 'pkill',         // Process management
  'env', 'export',               // Environment
  'rm',                          // Deletion (needs confirmation)
  'npm', 'yarn', 'pnpm',         // Package managers
  'pip', 'pip3',                 // Python packages
  'brew', 'apt', 'yum',          // System packages
  'git',                         // Version control
  'docker', 'docker-compose',    // Containers
  // Windows-specific moderate risk
  'copy', 'xcopy', 'robocopy',
  'move', 'rename', 'del', 'erase',
  'remove-item',
  'rmdir', 'rd', 'mkdir',
  'attrib', 'icacls', 'takeown',
  'tasklist', 'taskkill',
  'sc', 'schtasks', 'net',
  'powershell', 'pwsh',
];

// Commands that are ALWAYS blocked regardless of mode
export const BLOCKED_COMMANDS = [
  'sudo', 'su',                  // Privilege escalation
  'rm -rf /',                    // System destruction
  'mkfs',                        // Filesystem formatting
  'dd',                          // Raw disk operations
  ':(){ :|:& };:',               // Fork bomb
  'shutdown', 'reboot', 'halt',  // System control
  'passwd',                      // Password changes
  // Windows-specific high-risk commands
  'format', 'diskpart', 'bcdedit',
  'reg', 'regedit', 'cipher',
  'sfc', 'dism', 'wmic',
];

// Patterns that indicate dangerous operations
export const BLOCKED_PATTERNS = [
  /rm\s+-rf\b/i,                // rm -rf
  /rm\s+(-[rf]+\s+)*\//i,       // rm with root path
  />\s*\/dev\//i,               // Redirecting to devices
  /\|\s*sh\b/i,                 // Piping to shell
  /\|\s*bash\b/i,               // Piping to bash
  /eval\s+/i,                   // Eval commands
  /`.*`/,                       // Backtick execution
  /\$\(.*\)/,                   // Command substitution
  /del\s+\/[qsf]*\s*[a-z]:\\/i, // Windows delete on drive root
  /rmdir\s+\/[sq]*\s*[a-z]:\\/i,// Windows rmdir on drive root
  /rd\s+\/[sq]*\s*[a-z]:\\/i,   // Windows rd on drive root
  /format\s+[a-z]:/i,           // Windows format drive
  /diskpart/i,                  // Disk partitioning
];

// -----------------------------------------------------------------------------
// API Configuration
// -----------------------------------------------------------------------------

export const CLAUDE_MODEL = 'claude-sonnet-4-20250514';
export const MAX_TOKENS = 4096;

// Subscription API (placeholder - implement your own backend)
export const SUBSCRIPTION_API_URL = 'https://api.ruiztechservices.com/nucleus-bot';

// -----------------------------------------------------------------------------
// Ollama Configuration
// -----------------------------------------------------------------------------

export const OLLAMA_BASE_URL = 'http://localhost:11434';
export const OLLAMA_STATUS_CHECK_INTERVAL = 30000; // 30 seconds
export const OLLAMA_REQUEST_TIMEOUT = 120000; // 2 minutes for slow models

// Default model configurations
export const DEFAULT_CLAUDE_MODEL = {
  id: CLAUDE_MODEL,
  name: 'Claude Sonnet 4',
  provider: 'claude' as const,
};

// Available Claude models
export const CLAUDE_MODELS = [
  { id: 'claude-opus-4-5-20251101', name: 'Claude Opus 4.5', provider: 'claude' as const },
  { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', provider: 'claude' as const },
  { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', provider: 'claude' as const },
  { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', provider: 'claude' as const },
];

// -----------------------------------------------------------------------------
// OpenAI Configuration
// -----------------------------------------------------------------------------

export const OPENAI_REQUEST_TIMEOUT = 120000; // 2 minutes

// Default OpenAI model
export const DEFAULT_OPENAI_MODEL = {
  id: 'gpt-4o',
  name: 'GPT-4o',
  provider: 'openai' as const,
};

// Available OpenAI models
export const OPENAI_MODELS = [
  { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' as const },
  { id: 'gpt-4o-mini', name: 'GPT-4o Mini', provider: 'openai' as const },
  { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', provider: 'openai' as const },
  { id: 'gpt-4', name: 'GPT-4', provider: 'openai' as const },
  { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo', provider: 'openai' as const },
];

// -----------------------------------------------------------------------------
// UI Constants
// -----------------------------------------------------------------------------

export const WINDOW_WIDTH = 380;
export const WINDOW_HEIGHT = 520;
export const LOCAL_SERVER_PORT = 47823; // Random high port for local server

// -----------------------------------------------------------------------------
// IPC Channels
// -----------------------------------------------------------------------------

export const IPC = {
  SEND_MESSAGE: 'send-message',
  NEW_CONVERSATION: 'new-conversation',
  LOAD_CONVERSATION: 'load-conversation',
  LIST_CONVERSATIONS: 'list-conversations',
  DELETE_CONVERSATION: 'delete-conversation',
  GET_CONFIG: 'get-config',
  SAVE_CONFIG: 'save-config',
  TOOL_CONFIRM_REQUEST: 'tool-confirmation-request',
  TOOL_CONFIRM_RESPONSE: 'tool-confirmation-response',
  APPROVE_WRITE_FILE: 'approve-write-file',
  CHECK_FOR_UPDATES: 'check-for-updates',
  DOWNLOAD_UPDATE: 'download-update',
  INSTALL_UPDATE: 'install-update',
  UPDATE_STATUS: 'update-status',
  OPEN_IN_BROWSER: 'open-in-browser',
  TOGGLE_WINDOW: 'toggle-window',
  HIDE_WINDOW: 'hide-window',
  SHOW_SETUP: 'show-setup',
  STREAM_CHUNK: 'stream-chunk',
  STREAM_END: 'stream-end',
  GET_PROMPT_SUGGESTIONS: 'get-prompt-suggestions',
  // LLM Provider channels
  GET_AVAILABLE_MODELS: 'get-available-models',
  GET_OLLAMA_STATUS: 'get-ollama-status',
  // Auth channels
  AUTH_SIGN_IN_GOOGLE: 'auth-sign-in-google',
  AUTH_SIGN_IN_PASSWORD: 'auth-sign-in-password',
  AUTH_SIGN_UP: 'auth-sign-up',
  AUTH_SIGN_OUT: 'auth-sign-out',
  AUTH_GET_STATE: 'auth-get-state',
  AUTH_REFRESH_CREDITS: 'auth-refresh-credits',
  AUTH_STATE_CHANGE: 'auth-state-change',
  AUTH_OPEN_BUY_CREDITS: 'auth-open-buy-credits',
  AUTH_OPEN_SUBSCRIBE: 'auth-open-subscribe',
} as const;

// -----------------------------------------------------------------------------
// Nucleus API Configuration
// -----------------------------------------------------------------------------

const NUCLEUS_DEFAULT_SITE_URL = 'https://luis-ruiz.com';

/** Base URL for the Nucleus host site (configurable via NUCLEUS_SITE_URL env var). */
export const NUCLEUS_SITE_URL = process.env.NUCLEUS_SITE_URL || NUCLEUS_DEFAULT_SITE_URL;

/** Nucleus API base (derived from NUCLEUS_SITE_URL). */
export const NUCLEUS_API_BASE = `${NUCLEUS_SITE_URL}/api/nucleus`;

/** OAuth callback URL for Supabase auth redirect. */
export const NUCLEUS_OAUTH_REDIRECT_URL = `${NUCLEUS_SITE_URL}/nucleus/auth/callback`;

/** OAuth success URL (tokens/code delivered here). */
export const NUCLEUS_OAUTH_SUCCESS_URL = `${NUCLEUS_SITE_URL}/nucleus/auth/callback/success`;

/** Contact/support page URL. */
export const NUCLEUS_SUPPORT_URL = `${NUCLEUS_SITE_URL}/contact`;
