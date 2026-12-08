import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { isValidClerkPublishableKey } from '@/lib/clerkConfig';

export const dynamic = 'force-dynamic';

export default function SignUpPage() {
  const clerkEnabled = isValidClerkPublishableKey(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  );

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-[#5345ED] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to SafeBank AI Dashboard</span>
        </Link>

        {clerkEnabled ? (
          <div className="flex justify-center">
            <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-sm space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-[#5345ED] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-black text-slate-900">Create SafeBank AI Account</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Clerk authentication keys are not configured in this local environment. Configure{' '}
              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
              </code>{' '}
              and{' '}
              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                CLERK_SECRET_KEY
              </code>{' '}
              to enable registration.
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center bg-[#5345ED] text-white text-xs font-bold px-5 py-3 rounded-xl hover:bg-[#4335dc] transition-colors"
            >
              Return to Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
