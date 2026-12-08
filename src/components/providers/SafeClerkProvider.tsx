'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ClerkProvider,
  SignInButton,
  SignUpButton,
  UserButton,
  useUser,
} from '@clerk/nextjs';
import { LogOut, Shield, UserPlus } from 'lucide-react';
import { isValidClerkPublishableKey } from '@/lib/clerkConfig';

export interface SafeUserShape {
  id: string;
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
  primaryPhoneNumber?: { phoneNumber: string } | null;
  publicMetadata?: Record<string, unknown>;
  unsafeMetadata?: Record<string, unknown>;
}

interface LocalApiUser {
  id: string;
  clerkId: string;
  email: string;
  name: string | null;
  phone: string | null;
  city: string | null;
  role: string;
}

interface SafeClerkContextValue {
  clerkEnabled: boolean;
  isLoaded: boolean;
  isSignedIn: boolean;
  user: SafeUserShape | null;
  refreshAuth: () => Promise<void>;
  signOutLocal: () => Promise<void>;
}

export const AUTH_CHANGED_EVENT = 'safebank-auth-changed';

const SafeClerkContext = createContext<SafeClerkContextValue>({
  clerkEnabled: false,
  isLoaded: true,
  isSignedIn: false,
  user: null,
  refreshAuth: async () => {},
  signOutLocal: async () => {},
});

function toSafeUserShape(u: LocalApiUser): SafeUserShape {
  const parts = (u.name || '').trim().split(/\s+/).filter(Boolean);
  return {
    id: u.id,
    fullName: u.name ?? null,
    firstName: parts[0] ?? null,
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : null,
    primaryEmailAddress: u.email ? { emailAddress: u.email } : null,
    primaryPhoneNumber: u.phone ? { phoneNumber: u.phone } : null,
    publicMetadata: { role: u.role === 'admin' ? 'admin' : 'user' },
    unsafeMetadata: u.city ? { city: u.city } : {},
  };
}

function ClerkUserBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();

  const safeUser: SafeUserShape | null = user
    ? {
        id: user.id,
        fullName: user.fullName ?? null,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        primaryEmailAddress: user.primaryEmailAddress
          ? { emailAddress: user.primaryEmailAddress.emailAddress }
          : null,
        primaryPhoneNumber: user.primaryPhoneNumber
          ? { phoneNumber: user.primaryPhoneNumber.phoneNumber }
          : null,
        publicMetadata: user.publicMetadata as Record<string, unknown> | undefined,
        unsafeMetadata: user.unsafeMetadata as Record<string, unknown> | undefined,
      }
    : null;

  return (
    <SafeClerkContext.Provider
      value={{
        clerkEnabled: true,
        isLoaded,
        isSignedIn: Boolean(isSignedIn),
        user: safeUser,
        refreshAuth: async () => {},
        signOutLocal: async () => {},
      }}
    >
      {children}
    </SafeClerkContext.Provider>
  );
}

async function fetchLocalSessionUser(): Promise<SafeUserShape | null> {
  try {
    const res = await fetch('/api/auth/local', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.user && typeof data.user === 'object') {
      return toSafeUserShape(data.user as LocalApiUser);
    }
    return null;
  } catch {
    return null;
  }
}

function LocalAuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [user, setUser] = useState<SafeUserShape | null>(null);

  const refreshAuth = useCallback(async () => {
    const nextUser = await fetchLocalSessionUser();
    setUser(nextUser);
    setIsLoaded(true);
  }, []);

  const signOutLocal = useCallback(async () => {
    try {
      await fetch('/api/auth/local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'logout' }),
      });
    } finally {
      setUser(null);
      setIsLoaded(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchLocalSessionUser().then((nextUser) => {
      if (!cancelled) {
        setUser(nextUser);
        setIsLoaded(true);
      }
    });

    const handleAuthChanged = () => {
      fetchLocalSessionUser().then((nextUser) => {
        if (!cancelled) {
          setUser(nextUser);
          setIsLoaded(true);
        }
      });
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    };
  }, []);

  return (
    <SafeClerkContext.Provider
      value={{
        clerkEnabled: false,
        isLoaded,
        isSignedIn: Boolean(user),
        user,
        refreshAuth,
        signOutLocal,
      }}
    >
      {children}
    </SafeClerkContext.Provider>
  );
}

export function SafeClerkProvider({ children }: { children: React.ReactNode }) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const clerkEnabled = isValidClerkPublishableKey(publishableKey);

  if (!clerkEnabled) {
    return <LocalAuthProvider>{children}</LocalAuthProvider>;
  }

  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkUserBridge>{children}</ClerkUserBridge>
    </ClerkProvider>
  );
}

export function useSafeUser() {
  return useContext(SafeClerkContext);
}

export function SafeSignInButton({ children }: { children?: React.ReactNode }) {
  const { clerkEnabled } = useSafeUser();
  const content = children ?? (
    <span className="bg-[#5345ED] hover:bg-[#4335dc] text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer">
      Sign In
    </span>
  );

  if (clerkEnabled) {
    return <SignInButton mode="modal">{content}</SignInButton>;
  }
  return <Link href="/sign-in">{content}</Link>;
}

export function SafeSignUpButton({ children }: { children?: React.ReactNode }) {
  const { clerkEnabled } = useSafeUser();
  const content = children ?? (
    <span className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold px-3.5 py-2 rounded-xl transition-all shadow-2xs inline-flex items-center gap-1.5 cursor-pointer">
      <UserPlus className="w-3.5 h-3.5 text-[#5345ED]" />
      <span>Sign Up</span>
    </span>
  );

  if (clerkEnabled) {
    return <SignUpButton mode="modal">{content}</SignUpButton>;
  }
  return <Link href="/sign-up">{content}</Link>;
}

export function SafeUserButton() {
  const { clerkEnabled, isSignedIn, user, signOutLocal } = useSafeUser();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  if (!isSignedIn) {
    return null;
  }

  if (clerkEnabled) {
    return (
      <UserButton
        appearance={{
          elements: {
            avatarBox: 'w-9 h-9 rounded-xl shadow-xs',
          },
        }}
      />
    );
  }

  const displayName =
    user?.fullName ||
    user?.primaryEmailAddress?.emailAddress?.split('@')[0] ||
    'Guardian';
  const role = user?.publicMetadata?.role === 'admin' ? 'admin' : 'user';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'SB';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutLocal();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 shadow-2xs">
        <div
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-black text-white ${
            role === 'admin'
              ? 'bg-gradient-to-tr from-[#5345ED] to-amber-500'
              : 'bg-[#5345ED]'
          }`}
        >
          {initials}
        </div>
        <div className="hidden md:block leading-tight">
          <div className="text-xs font-bold text-slate-900 max-w-[130px] truncate">
            {displayName}
          </div>
          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider">
            {role === 'admin' ? (
              <span className="text-[#5345ED] inline-flex items-center gap-0.5">
                <Shield className="w-2.5 h-2.5" />
                Admin
              </span>
            ) : (
              <span className="text-emerald-600">Verified User</span>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        title="Sign Out"
        className="inline-flex items-center gap-1.5 bg-white hover:bg-red-50 text-slate-700 hover:text-red-600 border border-slate-200 hover:border-red-200 text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
      </button>
    </div>
  );
}
