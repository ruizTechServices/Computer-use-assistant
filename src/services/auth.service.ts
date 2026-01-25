// =============================================================================
// AUTH SERVICE - nucleus-bot
// Supabase authentication with Google OAuth for Electron
// =============================================================================

import { BrowserWindow, shell, safeStorage } from 'electron';
import { createClient, SupabaseClient, Session, User } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import { BASE_PATH } from '../shared/constants';
import { NucleusUserProfile, AuthState, CreditPackage, SubscriptionPlan } from '../shared/types';

// -----------------------------------------------------------------------------
// Configuration 
// -----------------------------------------------------------------------------

const SUPABASE_URL = process.env.NUCLEUS_SUPABASE_URL || process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NUCLEUS_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

const AUTH_STATE_PATH = path.join(BASE_PATH, 'auth-state.json');
const NUCLEUS_API_BASE = 'https://luis-ruiz.com/api/nucleus';

// OAuth callback URL - server handles code exchange and redirects with tokens
const OAUTH_REDIRECT_URL = 'https://luis-ruiz.com/nucleus/auth/callback';
const OAUTH_SUCCESS_URL = 'https://luis-ruiz.com/nucleus/auth/callback/success';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface StoredAuthState {
  session: {
    access_token: string;
    refresh_token: string;
    expires_at?: number;
  } | null;
  user: {
    id: string;
    email: string;
  } | null;
}

// -----------------------------------------------------------------------------
// Auth Service Class
// -----------------------------------------------------------------------------

class AuthService {
  private supabase: SupabaseClient | null = null;
  private currentSession: Session | null = null;
  private currentUser: User | null = null;
  private nucleusProfile: NucleusUserProfile | null = null;
  private authWindow: BrowserWindow | null = null;
  private stateChangeCallbacks: Array<(state: AuthState) => void> = [];
  private isInitializing: boolean = true;

  constructor() {
    this.supabase = this.createSupabaseClient();

    // Load persisted session on startup
    this.loadPersistedSession();
  }

  // ---------------------------------------------------------------------------
  // Session Persistence
  // ---------------------------------------------------------------------------

  private async loadPersistedSession(): Promise<void> {
    try {
      if (fs.existsSync(AUTH_STATE_PATH)) {
        const data = fs.readFileSync(AUTH_STATE_PATH, 'utf-8');
        const stored: StoredAuthState = JSON.parse(data);
        
        const accessToken = this.decryptValue(stored.session?.access_token || null);
        const refreshToken = this.decryptValue(stored.session?.refresh_token || null);

        if (accessToken && refreshToken) {
          const supabase = this.getSupabaseClient();
          if (!supabase) {
            this.clearPersistedSession();
            return;
          }

          // Restore session to Supabase client
          const { data: sessionData, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (!error && sessionData.session) {
            this.currentSession = sessionData.session;
            this.currentUser = sessionData.user;
            console.log('[Auth] Session restored for:', sessionData.user?.email);
            await this.fetchNucleusProfile();
          } else {
            console.log('[Auth] Failed to restore session:', error?.message);
            this.clearPersistedSession();
          }
        }
      }
    } catch (error) {
      console.error('[Auth] Error loading persisted session:', error);
    } finally {
      this.isInitializing = false;
      this.notifyStateChange();
    }
  }

  private persistSession(): void {
    try {
      // Ensure directory exists
      if (!fs.existsSync(BASE_PATH)) {
        fs.mkdirSync(BASE_PATH, { recursive: true });
      }

      const state: StoredAuthState = {
        session: this.currentSession ? {
          access_token: this.encryptValue(this.currentSession.access_token),
          refresh_token: this.encryptValue(this.currentSession.refresh_token),
          expires_at: this.currentSession.expires_at,
        } : null,
        user: this.currentUser ? {
          id: this.currentUser.id,
          email: this.currentUser.email || '',
        } : null,
      };

      fs.writeFileSync(AUTH_STATE_PATH, JSON.stringify(state, null, 2));
      console.log('[Auth] Session persisted');
    } catch (error) {
      console.error('[Auth] Error persisting session:', error);
    }
  }

  private clearPersistedSession(): void {
    try {
      if (fs.existsSync(AUTH_STATE_PATH)) {
        fs.unlinkSync(AUTH_STATE_PATH);
      }
    } catch (error) {
      console.error('[Auth] Error clearing persisted session:', error);
    }
  }

  // ---------------------------------------------------------------------------
  // Auth State Management
  // ---------------------------------------------------------------------------

  public onAuthStateChange(callback: (state: AuthState) => void): () => void {
    this.stateChangeCallbacks.push(callback);
    
    // Immediately call with current state
    callback(this.getAuthState());

    // Return unsubscribe function
    return () => {
      const index = this.stateChangeCallbacks.indexOf(callback);
      if (index > -1) {
        this.stateChangeCallbacks.splice(index, 1);
      }
    };
  }

  private notifyStateChange(): void {
    const state = this.getAuthState();
    this.stateChangeCallbacks.forEach(cb => cb(state));
  }

  public getAuthState(): AuthState {
    return {
      isAuthenticated: !!this.currentSession,
      isLoading: this.isInitializing,
      user: this.currentUser ? {
        id: this.currentUser.id,
        email: this.currentUser.email || '',
      } : null,
      session: this.currentSession ? {
        access_token: this.currentSession.access_token,
        refresh_token: this.currentSession.refresh_token,
        expires_at: this.currentSession.expires_at,
      } : null,
      profile: this.nucleusProfile,
    };
  }

  // ---------------------------------------------------------------------------
  // Google OAuth Flow
  // ---------------------------------------------------------------------------

  public async signInWithGoogle(): Promise<{ success: boolean; error?: string }> {
    try {
      const supabase = this.getSupabaseClient();
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured' };
      }

      // Generate OAuth URL
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: OAUTH_REDIRECT_URL,
          skipBrowserRedirect: true, // We'll handle the redirect ourselves
        },
      });

      if (error || !data.url) {
        return { success: false, error: error?.message || 'Failed to generate OAuth URL' };
      }

      console.log('[Auth] Opening OAuth window:', data.url);

      // Open OAuth flow in a new window
      return new Promise((resolve) => {
        let resolved = false;
        const resolveOnce = (value: { success: boolean; error?: string }) => {
          if (resolved) return;
          resolved = true;
          resolve(value);
        };

        this.authWindow = new BrowserWindow({
          width: 500,
          height: 700,
          show: true,
          title: 'Sign in with Google - Nucleus Bot',
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
          },
        });

        this.authWindow.loadURL(data.url);

        // Listen for navigation to success URL
        this.authWindow.webContents.on('will-navigate', async (event, url) => {
          await this.handleOAuthCallback(event, url, resolveOnce);
        });

        this.authWindow.webContents.on('will-redirect', async (event, url) => {
          await this.handleOAuthCallback(event, url, resolveOnce);
        });

        // Also check after page loads (for when tokens are in URL params)
        this.authWindow.webContents.on('did-navigate', async (_event, url) => {
          if (url.startsWith(OAUTH_SUCCESS_URL)) {
            await this.handleSuccessUrl(url, resolveOnce);
          }
        });

        // Handle window close
        this.authWindow.on('closed', () => {
          this.authWindow = null;
          // If we get here without resolving, user closed the window
          resolveOnce({ success: false, error: 'Auth window closed by user' });
        });
      });
    } catch (error) {
      console.error('[Auth] Google sign-in error:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  private async handleOAuthCallback(
    event: Electron.Event,
    url: string,
    resolve: (value: { success: boolean; error?: string }) => void
  ): Promise<void> {
    console.log('[Auth] Navigation detected:', url);

    // Check if this is our success URL with tokens
    if (url.startsWith(OAUTH_SUCCESS_URL)) {
      event.preventDefault();
      await this.handleSuccessUrl(url, resolve);
    }
  }

  private async handleSuccessUrl(
    url: string,
    resolve: (value: { success: boolean; error?: string }) => void
  ): Promise<void> {
    try {
      const finalize = (value: { success: boolean; error?: string }) => {
        resolve(value);
        this.authWindow?.close();
        this.authWindow = null;
      };

      const supabase = this.getSupabaseClient();
      if (!supabase) {
        finalize({ success: false, error: 'Supabase is not configured' });
        return;
      }

      const urlObj = new URL(url);
      const code = urlObj.searchParams.get('code');
      const accessToken = urlObj.searchParams.get('access_token');
      const refreshToken = urlObj.searchParams.get('refresh_token');

      if (code) {
        console.log('[Auth] Auth code received, exchanging for session...');
        const { data: sessionData, error: sessionError } = await supabase.auth.exchangeCodeForSession(code);

        if (!sessionError && sessionData.session) {
          this.currentSession = sessionData.session;
          this.currentUser = sessionData.user;
          this.persistSession();
          await this.fetchNucleusProfile();
          this.notifyStateChange();

          finalize({ success: true });
          return;
        }

        finalize({ success: false, error: sessionError?.message || 'Failed to exchange auth code' });
        return;
      }

      if (accessToken && refreshToken) {
        console.log('[Auth] Tokens received, setting session (legacy flow)...');

        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (!sessionError && sessionData.session) {
          this.currentSession = sessionData.session;
          this.currentUser = sessionData.user;
          this.persistSession();
          await this.fetchNucleusProfile();
          this.notifyStateChange();

          finalize({ success: true });
          return;
        }

        finalize({ success: false, error: sessionError?.message || 'Failed to set session' });
        return;
      }

      console.log('[Auth] Success URL but no code or tokens found');
      finalize({ success: false, error: 'Missing auth code or tokens' });
    } catch (error) {
      console.error('[Auth] Error handling success URL:', error);
      resolve({ success: false, error: (error as Error).message });
      this.authWindow?.close();
      this.authWindow = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Email/Password Auth
  // ---------------------------------------------------------------------------

  public async signInWithPassword(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const supabase = this.getSupabaseClient();
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      this.currentSession = data.session;
      this.currentUser = data.user;
      this.persistSession();
      await this.fetchNucleusProfile();
      this.notifyStateChange();

      return { success: true };
    } catch (error) {
      console.error('[Auth] Sign-in error:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  public async signUp(email: string, password: string): Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }> {
    try {
      const supabase = this.getSupabaseClient();
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured' };
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: OAUTH_REDIRECT_URL,
        },
      });

      if (error) {
        return { success: false, error: error.message };
      }

      // If email confirmation is required
      if (!data.session) {
        return { 
          success: true, 
          needsConfirmation: true,
          error: 'Please check your email to confirm your account' 
        };
      }

      this.currentSession = data.session;
      this.currentUser = data.user;
      this.persistSession();
      await this.fetchNucleusProfile();
      this.notifyStateChange();

      return { success: true };
    } catch (error) {
      console.error('[Auth] Sign-up error:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  // ---------------------------------------------------------------------------
  // Sign Out
  // ---------------------------------------------------------------------------

  public async signOut(): Promise<{ success: boolean; error?: string }> {
    try {
      const supabase = this.getSupabaseClient();
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured' };
      }

      const { error } = await supabase.auth.signOut();
      
      if (error) {
        console.error('[Auth] Sign-out error:', error);
      }

      // Clear local state regardless of Supabase response
      this.currentSession = null;
      this.currentUser = null;
      this.nucleusProfile = null;
      this.clearPersistedSession();
      this.notifyStateChange();

      return { success: true };
    } catch (error) {
      console.error('[Auth] Sign-out error:', error);
      // Still clear local state
      this.currentSession = null;
      this.currentUser = null;
      this.nucleusProfile = null;
      this.clearPersistedSession();
      this.notifyStateChange();
      return { success: true };
    }
  }

  // ---------------------------------------------------------------------------
  // Nucleus Profile & Credits
  // ---------------------------------------------------------------------------

  public async fetchNucleusProfile(): Promise<NucleusUserProfile | null> {
    if (!this.currentSession) {
      console.log('[Auth] No session, cannot fetch profile');
      return null;
    }

    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/user/profile`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.currentSession.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Profile fetch failed: ${response.status}`);
      }

      const data = await response.json();
      this.nucleusProfile = data.profile;
      this.notifyStateChange();
      
      console.log('[Auth] Nucleus profile loaded:', this.nucleusProfile?.email, 'Credits:', this.nucleusProfile?.credit_balance);
      return this.nucleusProfile;
    } catch (error) {
      console.error('[Auth] Error fetching Nucleus profile:', error);
      return null;
    }
  }

  public async refreshCredits(): Promise<number | null> {
    const profile = await this.fetchNucleusProfile();
    return profile?.credit_balance ?? null;
  }

  // ---------------------------------------------------------------------------
  // Credit Packages & Subscriptions
  // ---------------------------------------------------------------------------

  public async getCreditPackages(): Promise<CreditPackage[]> {
    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/credits/packages`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) throw new Error('Failed to fetch packages');

      const data = await response.json();
      return data.packages || [];
    } catch (error) {
      console.error('[Auth] Error fetching credit packages:', error);
      return [];
    }
  }

  public async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/subscription/plans`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) throw new Error('Failed to fetch plans');

      const data = await response.json();
      return data.plans || [];
    } catch (error) {
      console.error('[Auth] Error fetching subscription plans:', error);
      return [];
    }
  }

  public async openBuyCredits(packageId: string): Promise<{ success: boolean; error?: string }> {
    if (!this.currentSession) {
      return { success: false, error: 'Not authenticated' };
    }

    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/credits/purchase`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.currentSession.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          package_id: packageId,
          success_url: `${NUCLEUS_API_BASE.replace('/api/nucleus', '')}/nucleus/purchase/success`,
          cancel_url: `${NUCLEUS_API_BASE.replace('/api/nucleus', '')}/nucleus/purchase/cancel`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to create checkout');
      }

      const data = await response.json();
      
      // Open Stripe checkout in default browser
      if (data.checkout_url) {
        await shell.openExternal(data.checkout_url);
        return { success: true };
      }

      return { success: false, error: 'No checkout URL received' };
    } catch (error) {
      console.error('[Auth] Error opening buy credits:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  public async openSubscribe(): Promise<{ success: boolean; error?: string }> {
    if (!this.currentSession) {
      return { success: false, error: 'Not authenticated' };
    }

    try {
      const response = await fetch(`${NUCLEUS_API_BASE}/subscription/create`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.currentSession.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          success_url: `${NUCLEUS_API_BASE.replace('/api/nucleus', '')}/nucleus/subscription/success`,
          cancel_url: `${NUCLEUS_API_BASE.replace('/api/nucleus', '')}/nucleus/subscription/cancel`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to create subscription checkout');
      }

      const data = await response.json();
      
      // Open Stripe checkout in default browser
      if (data.checkout_url) {
        await shell.openExternal(data.checkout_url);
        return { success: true };
      }

      return { success: false, error: 'No checkout URL received' };
    } catch (error) {
      console.error('[Auth] Error opening subscribe:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  // ---------------------------------------------------------------------------
  // Token Access
  // ---------------------------------------------------------------------------

  public getAccessToken(): string | null {
    return this.currentSession?.access_token || null;
  }

  public async refreshSession(): Promise<boolean> {
    if (!this.currentSession?.refresh_token) {
      return false;
    }

    try {
      const supabase = this.getSupabaseClient();
      if (!supabase) {
        return false;
      }

      const { data, error } = await supabase.auth.refreshSession({
        refresh_token: this.currentSession.refresh_token,
      });

      if (error || !data.session) {
        console.error('[Auth] Session refresh failed:', error);
        return false;
      }

      this.currentSession = data.session;
      this.currentUser = data.user;
      this.persistSession();
      this.notifyStateChange();

      return true;
    } catch (error) {
      console.error('[Auth] Session refresh error:', error);
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  public isAuthenticated(): boolean {
    return !!this.currentSession;
  }

  public getUser(): User | null {
    return this.currentUser;
  }

  public getProfile(): NucleusUserProfile | null {
    return this.nucleusProfile;
  }

  public getCreditBalance(): number {
    return this.nucleusProfile?.credit_balance ?? 0;
  }

  public hasActiveSubscription(): boolean {
    if (!this.nucleusProfile) return false;
    
    return (
      this.nucleusProfile.subscription_tier === 'pro' &&
      this.nucleusProfile.subscription_status === 'active' &&
      (this.nucleusProfile.subscription_ends_at === null ||
       new Date(this.nucleusProfile.subscription_ends_at) > new Date())
    );
  }

  public getSubscriptionTier(): string {
    return this.nucleusProfile?.subscription_tier || 'free';
  }

  // ---------------------------------------------------------------------------
  // Supabase Client + Encryption
  // ---------------------------------------------------------------------------

  private createSupabaseClient(): SupabaseClient | null {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      console.error('[Auth] Supabase configuration missing. Set NUCLEUS_SUPABASE_URL and NUCLEUS_SUPABASE_ANON_KEY.');
      return null;
    }

    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: true,
        persistSession: false,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    });
  }

  private getSupabaseClient(): SupabaseClient | null {
    if (!this.supabase) {
      this.supabase = this.createSupabaseClient();
    }
    return this.supabase;
  }

  private encryptValue(value: string): string {
    if (!safeStorage.isEncryptionAvailable()) {
      return value;
    }
    const encrypted = safeStorage.encryptString(value);
    return `enc:${encrypted.toString('base64')}`;
  }

  private decryptValue(value: string | null): string | null {
    if (!value) return null;
    if (!value.startsWith('enc:')) return value;
    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('[Auth] Safe storage unavailable; cannot decrypt token.');
      return null;
    }
    try {
      const buffer = Buffer.from(value.slice(4), 'base64');
      return safeStorage.decryptString(buffer);
    } catch (error) {
      console.warn('[Auth] Failed to decrypt stored token:', error);
      return null;
    }
  }
}

// Export singleton instance
export const authService = new AuthService();
