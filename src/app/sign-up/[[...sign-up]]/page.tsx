import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import { ArrowLeft } from 'lucide-react';
import { isValidClerkPublishableKey } from '@/lib/clerkConfig';
import { LocalSignUpForm } from '@/components/auth/LocalAuthForms';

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
          <LocalSignUpForm />
        )}
      </div>
    </div>
  );
}
