import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { SignUp } from '@clerk/react';
import { useAuth } from './AuthContext.jsx';
import { useClerkBridge, clerkLook } from './useClerkBridge.js';
import AuthShell from './AuthShell.jsx';

// Free demo sign-up: Clerk emails a 6-digit code; once it is entered correctly the person lands in their
// own demo clinic (7 days, limited patients, PDFs and AI questions).
function ClerkSignUp() {
  const [error, setError] = useState('');
  const { working } = useClerkBridge(setError);
  return (
    <>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {working ? <p className="py-6 text-center text-sm text-muted">Setting up your demo clinic…</p>
        : <SignUp routing="hash" signInUrl="/login" appearance={clerkLook} />}
    </>
  );
}

export default function SignUpPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;
  const ready = !!import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  return (
    <AuthShell title="Create your free demo account" subtitle="7 days free. Enter your email and we will send you a 6-digit code.">
      {ready ? <ClerkSignUp /> : <p className="rounded-lg bg-lavender px-3 py-2.5 text-xs text-ink">Demo sign-up is not set up yet.</p>}
      <p className="mb-0 mt-4 text-center text-xs text-muted">Already have an account? <Link className="font-semibold text-primary" to="/login">Sign in</Link></p>
    </AuthShell>
  );
}
