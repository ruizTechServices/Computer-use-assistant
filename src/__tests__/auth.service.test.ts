import { EventEmitter } from 'events';
import os from 'os';
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NUCLEUS_OAUTH_SUCCESS_URL } from '../shared/constants';

let latestWindow: MockBrowserWindow | null = null;

class MockWebContents extends EventEmitter {}

class MockBrowserWindow extends EventEmitter {
  webContents: MockWebContents;
  loadURL = vi.fn();

  constructor() {
    super();
    this.webContents = new MockWebContents();
    latestWindow = this;
  }

  close = vi.fn(() => {
    this.emit('closed');
  });
}

const shell = {
  openExternal: vi.fn(),
};

const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (value: string) => Buffer.from(value),
  decryptString: (value: Buffer) => value.toString(),
};

vi.mock('electron', () => ({
  BrowserWindow: MockBrowserWindow,
  shell,
  safeStorage,
}));

const session = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_at: 1_737_000_000,
};

const user = {
  id: 'user-123',
  email: 'test@example.com',
};

const mockAuth = {
  signInWithOAuth: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  setSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
};

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: mockAuth }),
}));

const flushPromises = () => new Promise<void>((resolve) => setImmediate(resolve));

async function loadAuthService() {
  const testHome = path.join(os.tmpdir(), `nucleus-auth-${Date.now()}`);
  process.env.USERPROFILE = testHome;
  process.env.HOME = testHome;
  process.env.NUCLEUS_SUPABASE_URL = 'https://supabase.test';
  process.env.NUCLEUS_SUPABASE_ANON_KEY = 'anon-test-key';

  const module = await import('../services/auth.service');
  return module.authService;
}

beforeEach(() => {
  vi.clearAllMocks();
  latestWindow = null;

  mockAuth.signInWithOAuth.mockResolvedValue({
    data: { url: 'https://auth.supabase.test/oauth' },
    error: null,
  });
  mockAuth.exchangeCodeForSession.mockResolvedValue({
    data: { session, user },
    error: null,
  });
  mockAuth.setSession.mockResolvedValue({
    data: { session, user },
    error: null,
  });

  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      profile: {
        id: user.id,
        email: user.email,
        credit_balance: 0,
        subscription_tier: 'free',
        subscription_status: null,
        subscription_ends_at: null,
      },
    }),
  }) as unknown as typeof fetch;
});

describe('AuthService OAuth flow', () => {
  it('exchanges auth code for session on success URL', async () => {
    vi.resetModules();
    const authService = await loadAuthService();

    const signInPromise = authService.signInWithGoogle();

    await flushPromises();
    expect(latestWindow).not.toBeNull();

    const event = { preventDefault: vi.fn() } as unknown as { preventDefault: () => void };
    latestWindow?.webContents.emit(
      'will-navigate',
      event,
      `${NUCLEUS_OAUTH_SUCCESS_URL}?code=test-code`
    );

    const result = await signInPromise;

    expect(result.success).toBe(true);
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith('test-code');
    expect(authService.isAuthenticated()).toBe(true);
  });

  it('falls back to token-based session when code is missing', async () => {
    vi.resetModules();
    const authService = await loadAuthService();

    const signInPromise = authService.signInWithGoogle();

    await flushPromises();
    expect(latestWindow).not.toBeNull();

    const event = { preventDefault: vi.fn() } as unknown as { preventDefault: () => void };
    latestWindow?.webContents.emit(
      'will-navigate',
      event,
      `${NUCLEUS_OAUTH_SUCCESS_URL}?access_token=legacy&refresh_token=legacy-refresh`
    );

    const result = await signInPromise;

    expect(result.success).toBe(true);
    expect(mockAuth.setSession).toHaveBeenCalledWith({
      access_token: 'legacy',
      refresh_token: 'legacy-refresh',
    });
    expect(authService.isAuthenticated()).toBe(true);
  });
});
