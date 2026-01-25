// =============================================================================
// CONFIG SERVICE - nucleus-bot
// Handles application configuration and persistence
// =============================================================================

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { safeStorage } from 'electron';
import { 
  AppConfig, 
  SubscriptionInfo 
} from '../shared/types';
import { 
  BASE_PATH, 
  CONFIG_PATH, 
  CHATS_PATH, 
  INDEX_PATH, 
  LOGS_PATH,
  ARTIFACTS_PATH,
  MEMORY_PATH,
  SCRATCH_PATH,
  DEFAULT_CONFIG 
} from '../shared/constants';

class ConfigService {
  private config: AppConfig;
  private initialized: boolean = false;

  constructor() {
    this.config = { ...DEFAULT_CONFIG };
  }

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.migrateLegacyData();

    // Ensure directory structure exists
    this.ensureDirectories();

    // Load or create config
    if (fs.existsSync(CONFIG_PATH)) {
      await this.loadConfig();
    } else {
      await this.saveConfig();
    }

    this.initialized = true;
  }

  private ensureDirectories(): void {
    const directories = [
      BASE_PATH,
      CHATS_PATH,
      INDEX_PATH,
      LOGS_PATH,
      ARTIFACTS_PATH,
      MEMORY_PATH,
      SCRATCH_PATH,
    ];
    
    for (const dir of directories) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.ensureWorkspaceReadme();
  }

  private migrateLegacyData(): void {
    const legacyBasePath = path.join(os.homedir(), '.gio-assistant');
    if (!fs.existsSync(legacyBasePath)) {
      return;
    }

    if (fs.existsSync(BASE_PATH)) {
      return;
    }

    try {
      fs.renameSync(legacyBasePath, BASE_PATH);
    } catch (error) {
      console.warn('Failed to migrate legacy data folder:', error);
    }
  }

  // ---------------------------------------------------------------------------
  // Config Operations
  // ---------------------------------------------------------------------------

  async loadConfig(): Promise<AppConfig> {
    try {
      const content = fs.readFileSync(CONFIG_PATH, 'utf-8');
      const loaded = JSON.parse(content) as Partial<AppConfig>;
      const decrypted = {
        ...loaded,
        apiKey: this.decryptValue(loaded.apiKey ?? null),
        openaiApiKey: this.decryptValue(loaded.openaiApiKey ?? null),
      };
      const merged = { ...DEFAULT_CONFIG, ...decrypted };

      if (merged.authMode !== 'credits' && merged.authMode !== 'subscription') {
        merged.authMode = DEFAULT_CONFIG.authMode;
      }

      this.config = merged;
      return this.config;
    } catch (error) {
      console.error('Failed to load config:', error);
      this.config = { ...DEFAULT_CONFIG };
      return this.config;
    }
  }

  async saveConfig(updates?: Partial<AppConfig>): Promise<void> {
    if (updates) {
      this.config = { ...this.config, ...updates };
    }

    try {
      const toSave: AppConfig = {
        ...this.config,
        apiKey: this.encryptValue(this.config.apiKey),
        openaiApiKey: this.encryptValue(this.config.openaiApiKey),
      };
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(toSave, null, 2));
    } catch (error) {
      console.error('Failed to save config:', error);
      throw error;
    }
  }

  getConfig(): AppConfig {
    return { ...this.config };
  }

  // ---------------------------------------------------------------------------
  // Encryption Helpers
  // ---------------------------------------------------------------------------

  private encryptValue(value: string | null): string | null {
    if (!value) return null;
    if (value.startsWith('enc:')) return value;

    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('Safe storage encryption not available; storing in plaintext.');
      return value;
    }

    const encrypted = safeStorage.encryptString(value);
    return `enc:${encrypted.toString('base64')}`;
  }

  private decryptValue(value: string | null): string | null {
    if (!value) return null;
    if (!value.startsWith('enc:')) return value;

    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('Safe storage encryption not available; cannot decrypt stored value.');
      return null;
    }

    try {
      const buffer = Buffer.from(value.slice(4), 'base64');
      return safeStorage.decryptString(buffer);
    } catch (error) {
      console.warn('Failed to decrypt stored value:', error);
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // API Key Management
  // ---------------------------------------------------------------------------

  hasApiKey(): boolean {
    return Boolean(this.config.apiKey) || this.config.subscriptionActive;
  }

  setApiKey(apiKey: string): void {
    this.config.apiKey = apiKey;
    this.saveConfig();
  }

  getApiKey(): string | null {
    // If subscription is active, we'd return the managed key
    // For now, just return user's key
    if (this.config.subscriptionActive) {
      // TODO: Fetch managed API key from subscription service
      return this.config.apiKey;
    }
    return this.config.apiKey;
  }

  clearApiKey(): void {
    this.config.apiKey = null;
    this.saveConfig();
  }

  // ---------------------------------------------------------------------------
  // OpenAI API Key Management
  // ---------------------------------------------------------------------------

  hasOpenAIApiKey(): boolean {
    return Boolean(this.config.openaiApiKey);
  }

  setOpenAIApiKey(apiKey: string): void {
    this.config.openaiApiKey = apiKey;
    this.saveConfig();
  }

  getOpenAIApiKey(): string | null {
    return this.config.openaiApiKey;
  }

  clearOpenAIApiKey(): void {
    this.config.openaiApiKey = null;
    this.saveConfig();
  }

  // ---------------------------------------------------------------------------
  // Security Mode
  // ---------------------------------------------------------------------------

  getSecurityMode(): AppConfig['securityMode'] {
    return this.config.securityMode;
  }

  setSecurityMode(mode: AppConfig['securityMode']): void {
    this.config.securityMode = mode;
    this.saveConfig();
  }

  // ---------------------------------------------------------------------------
  // Subscription Management (Placeholder for monetization)
  // ---------------------------------------------------------------------------

  async checkSubscription(): Promise<SubscriptionInfo> {
    // TODO: Implement actual subscription check against your backend
    // For now, return mock data
    return {
      active: this.config.subscriptionActive,
      tier: this.config.subscriptionTier,
      expiresAt: null,
      messagesRemaining: null,
      customerId: null,
    };
  }

  async activateSubscription(subscriptionData: {
    customerId: string;
    tier: 'basic' | 'pro';
  }): Promise<boolean> {
    // TODO: Implement actual subscription activation
    this.config.subscriptionActive = true;
    this.config.subscriptionTier = subscriptionData.tier;
    await this.saveConfig();
    return true;
  }

  async cancelSubscription(): Promise<boolean> {
    // TODO: Implement actual subscription cancellation
    this.config.subscriptionActive = false;
    this.config.subscriptionTier = null;
    await this.saveConfig();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Utility
  // ---------------------------------------------------------------------------

  needsSetup(): boolean {
    return this.config.authMode !== 'credits' && this.config.authMode !== 'subscription';
  }

  getBasePath(): string {
    return BASE_PATH;
  }

  getChatsPath(): string {
    return CHATS_PATH;
  }

  private ensureWorkspaceReadme(): void {
    const readmePath = path.join(BASE_PATH, 'README.md');
    if (fs.existsSync(readmePath)) {
      return;
    }

    const content = `# Nucleus Bot Workspace

This folder is used by Nucleus Bot to store local data.

## Structure

- chats/      Conversation history (markdown)
- index/      Conversation index
- logs/       Execution and audit logs
- artifacts/  Generated assets
- memory/     Long-term memory (future use)
- scratch/    Temporary files and drafts

You can safely delete this folder to reset local data.
`;

    try {
      fs.writeFileSync(readmePath, content, 'utf-8');
    } catch (error) {
      console.warn('Failed to create workspace README:', error);
    }
  }
}

// Export singleton instance
export const configService = new ConfigService();
