// =============================================================================
// AUTH SERVICE - nucleus-bot
// Supabase authentication with Google OAuth for Electron
// =============================================================================

import { BrowserWindow, shell } from 'electron';
import { createClient, SupabaseClient, Session, User } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import { BASE_PATH } from '../shared/constants';
import { NucleusUserProfile, AuthState, CreditPackage, SubscriptionPlan } from '../shared/types';

// -----------------------------------------------------------------------------
// Configuration 
// -----------------------------------------------------------------------------

const SUPABASE_URL = 'https://huyhgdsjpdjzokjwaspb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh1eWhnZHNqcGRqem9randhc3BiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MTE0MDMxOTAsImV4cCI6MjAyNjk3OTE5MH0.pMuKDSfnGGYUkVD1TIlLKPNLZKBLJFN-_0HPMCDo9bI';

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
  private supabase: SupabaseClient;
  private currentSession: Session | null = null;
  private currentUser: User | null = null;
  private nucleusProfile: NucleusUserProfile | null = null;
  private authWindow: BrowserWindow | null = null;
  private stateChangeCallbacks: Array<(state: AuthState) => void> = [];
  private isInitializing: boolean = true;

  constructor() {
    this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: true,
        persistSession: false, // We handle persistence ourselves
        detectSessionInUrl: false,
      },
    });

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
        
        if (stored.session?.access_token) {
          // Restore session to Supabase client
          const { data: sessionData, error } = await this.supabase.auth.setSession({
            access_token: stored.session.access_token,
            refresh_token: stored.session.refresh_token,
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
          access_token: this.currentSession.access_token,
          refresh_token: this.currentSession.refresh_token,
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
      // Generate OAuth URL
      const { data, error } = await this.supabase.auth.signInWithOAuth({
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
          await this.handleOAuthCallback(event, url, resolve);
        });

        this.authWindow.webContents.on('will-redirect', async (event, url) => {
          await this.handleOAuthCallback(event, url, resolve);
        });

        // Also check after page loads (for when tokens are in URL params)
        this.authWindow.webContents.on('did-navigate', async (_event, url) => {
          if (url.startsWith(OAUTH_SUCCESS_URL)) {
            await this.handleSuccessUrl(url, resolve);
          }
        });

        // Handle window close
        this.authWindow.on('closed', () => {
          this.authWindow = null;
          // If we get here without resolving, user closed the window
          resolve({ success: false, error: 'Auth window closed by user' });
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
      const urlObj = new URL(url);
      const accessToken = urlObj.searchParams.get('access_token');
      const refreshToken = urlObj.searchParams.get('refresh_token');

      if (accessToken && refreshToken) {
        console.log('[Auth] Tokens received, setting session...');

        // Set session in Supabase
        const { data: sessionData, error: sessionError } = await this.supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (!sessionError && sessionData.session) {
          this.currentSession = sessionData.session;
          this.currentUser = sessionData.user;
          this.persistSession();
          await this.fetchNucleusProfile();
          this.notifyStateChange();

          this.authWindow?.close();
          this.authWindow = null;
          resolve({ success: true });
          return;
        } else {
          this.authWindow?.close();
          this.authWindow = null;
          resolve({ success: false, error: sessionError?.message || 'Failed to set session' });
          return;
        }
      }

      // No tokens in URL
      console.log('[Auth] Success URL but no tokens found');
    } catch (error) {
      console.error('[Auth] Error handling success URL:', error);
      this.authWindow?.close();
      this.authWindow = null;
      resolve({ success: false, error: (error as Error).message });
    }
  }

  // ---------------------------------------------------------------------------
  // Email/Password Auth
  // ---------------------------------------------------------------------------

  public async signInWithPassword(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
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
      const { data, error } = await this.supabase.auth.signUp({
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
      const { error } = await this.supabase.auth.signOut();
      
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
      const { data, error } = await this.supabase.auth.refreshSession({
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
}

// Export singleton instance
export const authService = new AuthService();
