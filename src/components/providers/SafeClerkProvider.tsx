'use client';

import React, { createContext, useContext } from 'react';
import Link from 'next/link';
import {
  ClerkProvider,
  SignInButton,
  UserButton,
  useUser,
} from '@clerk/nextjs';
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

interface SafeClerkContextValue {
  clerkEnabled: boolean;
  isLoaded: boolean;
  isSignedIn: boolean;
  user: SafeUserShape | null;
}

const SafeClerkContext = createContext<SafeClerkContextValue>({
  clerkEnabled: false,
  isLoaded: true,
  isSignedIn: false,
  user: null,
});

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
    return (
      <SafeClerkContext.Provider
        value={{
          clerkEnabled: false,
          isLoaded: true,
          isSignedIn: false,
          user: null,
        }}
      >
        {children}
      </SafeClerkContext.Provider>
    );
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

export function SafeSignInButton({ children }: { children: React.ReactNode }) {
  const { clerkEnabled } = useSafeUser();
  if (clerkEnabled) {
    return <SignInButton mode="modal">{children}</SignInButton>;
  }
  return <Link href="/sign-in">{children}</Link>;
}

export function SafeUserButton() {
  const { clerkEnabled, isSignedIn } = useSafeUser();
  if (!clerkEnabled || !isSignedIn) {
    return null;
  }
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
