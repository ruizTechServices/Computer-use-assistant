// =============================================================================
// USE AUTH HOOK - nucleus-bot
// React hook for authentication state management
// =============================================================================

import { useState, useEffect, useCallback } from 'react';
import { AuthState, CreditPackage, SubscriptionPlan } from '../../shared/types';

interface UseAuthReturn {
  // State
  authState: AuthState;
  isAuthenticated: boolean;
  isLoading: boolean;
  creditBalance: number;
  subscriptionTier: string;
  hasActiveSubscription: boolean;
  userEmail: string | null;
  
  // Actions
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  signInWithPassword: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (email: string, password: string) => Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }>;
  signOut: () => Promise<{ success: boolean; error?: string }>;
  refreshCredits: () => Promise<void>;
  
  // Credit/Subscription actions
  getCreditPackages: () => Promise<CreditPackage[]>;
  getSubscriptionPlans: () => Promise<SubscriptionPlan[]>;
  openBuyCredits: (packageId: string) => Promise<{ success: boolean; error?: string }>;
  openSubscribe: () => Promise<{ success: boolean; error?: string }>;
}

const DEFAULT_AUTH_STATE: AuthState = {
  isAuthenticated: false,
  isLoading: true,
  user: null,
  session: null,
  profile: null,
};

export function useAuth(): UseAuthReturn {
  const [authState, setAuthState] = useState<AuthState>(DEFAULT_AUTH_STATE);

  // Load initial auth state
  useEffect(() => {
    const loadAuthState = async () => {
      try {
        const state = await window.electronAPI.getAuthState();
        setAuthState(state);
      } catch (error) {
        console.error('[useAuth] Failed to load auth state:', error);
        setAuthState({ ...DEFAULT_AUTH_STATE, isLoading: false });
      }
    };

    loadAuthState();

    // Listen for auth state changes
    window.electronAPI.onAuthStateChange((state) => {
      setAuthState(state);
    });
  }, []);

  // Computed values
  const isAuthenticated = authState.isAuthenticated;
  const isLoading = authState.isLoading;
  const creditBalance = authState.profile?.credit_balance ?? 0;
  const subscriptionTier = authState.profile?.subscription_tier ?? 'free';
  const userEmail = authState.user?.email ?? authState.profile?.email ?? null;
  
  const hasActiveSubscription = 
    authState.profile?.subscription_tier === 'pro' &&
    authState.profile?.subscription_status === 'active' &&
    (authState.profile?.subscription_ends_at === null ||
     new Date(authState.profile.subscription_ends_at) > new Date());

  // Actions
  const signInWithGoogle = useCallback(async () => {
    return window.electronAPI.signInWithGoogle();
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    return window.electronAPI.signInWithPassword(email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    return window.electronAPI.signUp(email, password);
  }, []);

  const signOut = useCallback(async () => {
    return window.electronAPI.signOut();
  }, []);

  const refreshCredits = useCallback(async () => {
    await window.electronAPI.refreshCredits();
  }, []);

  const getCreditPackages = useCallback(async (): Promise<CreditPackage[]> => {
    const result = await window.electronAPI.getCreditPackages();
    return result.packages ?? [];
  }, []);

  const getSubscriptionPlans = useCallback(async (): Promise<SubscriptionPlan[]> => {
    const result = await window.electronAPI.getSubscriptionPlans();
    return result.plans ?? [];
  }, []);

  const openBuyCredits = useCallback(async (packageId: string) => {
    return window.electronAPI.openBuyCredits(packageId);
  }, []);

  const openSubscribe = useCallback(async () => {
    return window.electronAPI.openSubscribe();
  }, []);

  return {
    authState,
    isAuthenticated,
    isLoading,
    creditBalance,
    subscriptionTier,
    hasActiveSubscription,
    userEmail,
    signInWithGoogle,
    signInWithPassword,
    signUp,
    signOut,
    refreshCredits,
    getCreditPackages,
    getSubscriptionPlans,
    openBuyCredits,
    openSubscribe,
  };
}
