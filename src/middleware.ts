import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import {
  isValidClerkPublishableKey,
  isValidClerkSecretKey,
} from '@/lib/clerkConfig';

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/health',
  '/api/analyze',
  '/api/feedback',
  '/api/auth/local(.*)',
]);

const isProtectedApiRoute = createRouteMatcher([
  '/api/history(.*)',
  '/api/reports(.*)',
  '/api/admin(.*)',
  '/api/auth/sync(.*)',
]);

const clerkAuthHandler = clerkMiddleware(async (auth, req) => {
  if (isProtectedApiRoute(req)) {
    const authState = await auth();
    if (!authState.userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return;
  }

  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  const hasClerkKeys =
    isValidClerkPublishableKey(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
    isValidClerkSecretKey(process.env.CLERK_SECRET_KEY);

  if (!hasClerkKeys || process.env.NODE_ENV === 'test' || process.env.SAFEBANK_TEST_MODE === 'enabled') {
    // Route handlers themselves enforce strict Clerk / test-HMAC auth and return 401/403
    return NextResponse.next();
  }

  return clerkAuthHandler(req, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|json|webmanifest|fontawesome|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
