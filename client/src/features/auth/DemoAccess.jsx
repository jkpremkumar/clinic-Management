import { Link } from 'react-router-dom';
import { SignInButton } from '@clerk/react';
import { useClerkBridge, clerkLook } from './useClerkBridge.js';

// Under the sign-in form: create a free demo account, or sign back in to one (email code or Google).
export default function DemoAccess({ onError }) {
  const { isLoaded, working } = useClerkBridge(onError);
  return (
    <div className="mt-5">
      <div className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
        <span className="h-px flex-1 bg-line" />New to Clinq?<span className="h-px flex-1 bg-line" />
      </div>
      <Link to="/sign-up" className="flex h-11 w-full items-center justify-center rounded-lg border border-primary bg-white text-[14px] font-semibold text-primary no-underline hover:bg-lavender">
        Create a free demo account
      </Link>
      <p className="mb-0 mt-2 text-center text-[11px] leading-snug text-muted">7 days free</p>
      <p className="mb-0 mt-3 text-center text-xs text-muted">
        Already have a demo account?{' '}
        <SignInButton mode="modal" appearance={clerkLook}>
          <button type="button" disabled={!isLoaded || working} className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-primary hover:underline disabled:opacity-60">
            {working ? 'Signing you in…' : 'Sign in with email code'}
          </button>
        </SignInButton>
      </p>
    </div>
  );
}
