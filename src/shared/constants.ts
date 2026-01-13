// =============================================================================
// SHARED CONSTANTS - gio-assistant
// =============================================================================

import * as path from 'path';
import * as os from 'os';

// -----------------------------------------------------------------------------
// Paths
// -----------------------------------------------------------------------------

export const APP_NAME = 'gio-assistant';
export const BASE_PATH = path.join(os.homedir(), `.${APP_NAME}`);
export const CHATS_PATH = path.join(BASE_PATH, 'chats');
export const INDEX_PATH = path.join(BASE_PATH, 'index');
export const LOGS_PATH = path.join(BASE_PATH, 'logs');
export const CONFIG_PATH = path.join(BASE_PATH, 'config.json');

// -----------------------------------------------------------------------------
// Default Configuration
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  apiKey: null,
  subscriptionActive: false,
  subscriptionTier: null,
  securityMode: 'confirm-risky' as const,
  theme: 'system' as const,
  globalHotkey: 'CommandOrControl+Shift+Space',
  startOnBoot: false,
  showInDock: false,
  autoOpenCreatedFiles: false,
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
  'npm', 'yarn', 'pnpm',         // Package managers
  'pip', 'pip3',                 // Python packages
  'brew', 'apt', 'yum',          // System packages
  'git',                         // Version control
  'docker', 'docker-compose',    // Containers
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
];

// Patterns that indicate dangerous operations
export const BLOCKED_PATTERNS = [
  /rm\s+(-[rf]+\s+)*\//i,       // rm with root path
  />\s*\/dev\//i,               // Redirecting to devices
  /\|\s*sh\b/i,                 // Piping to shell
  /\|\s*bash\b/i,               // Piping to bash
  /eval\s+/i,                   // Eval commands
  /`.*`/,                       // Backtick execution
  /\$\(.*\)/,                   // Command substitution
];

// -----------------------------------------------------------------------------
// API Configuration
// -----------------------------------------------------------------------------

export const CLAUDE_MODEL = 'claude-sonnet-4-20250514';
export const MAX_TOKENS = 4096;

// Subscription API (placeholder - implement your own backend)
export const SUBSCRIPTION_API_URL = 'https://api.ruiztechservices.com/gio-assistant';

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
  GET_CONFIG: 'get-config',
  SAVE_CONFIG: 'save-config',
  TOOL_CONFIRM_REQUEST: 'tool-confirmation-request',
  TOOL_CONFIRM_RESPONSE: 'tool-confirmation-response',
  OPEN_IN_BROWSER: 'open-in-browser',
  TOGGLE_WINDOW: 'toggle-window',
  HIDE_WINDOW: 'hide-window',
  SHOW_SETUP: 'show-setup',
  STREAM_CHUNK: 'stream-chunk',
  STREAM_END: 'stream-end',
} as const;
