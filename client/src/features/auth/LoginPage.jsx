import { useState } from 'react';
import DemoAccess from './DemoAccess.jsx';
import { DEMO_NOTICE } from '../../services/api.js';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from './AuthContext.jsx';
import { errorMessage } from '../../services/api.js';
import AuthShell, { Field, btnCls, inputCls } from './AuthShell.jsx';

const schema = z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

export default function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [error, setError] = useState('');
  // e.g. "Your 7-day free demo has ended…", left by the app when it signed the person out
  const [notice] = useState(() => { const n = sessionStorage.getItem(DEMO_NOTICE); sessionStorage.removeItem(DEMO_NOTICE); return n; });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  if (user) return <Navigate to={location.state?.from ?? (user.isSuperAdmin ? '/admin' : '/dashboard')} replace />;

  const onSubmit = async ({ email, password }) => {
    setError('');
    try { await login(email, password); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <AuthShell title="Sign in" subtitle="Access your clinic workspace.">
      {notice && <p role="alert" className="mb-4 rounded-lg border border-[#dcd7fb] bg-lavender px-3 py-2.5 text-xs leading-relaxed text-ink">{notice}</p>}
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Email" error={errors.email?.message}><input className={inputCls} type="email" autoComplete="username" {...register('email')} /></Field>
        <Field label="Password" error={errors.password?.message}><input className={inputCls} type="password" autoComplete="current-password" {...register('password')} /></Field>
        {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <button className={btnCls} disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mb-0 mt-4 text-center text-xs"><Link className="text-primary" to="/forgot-password">Forgot password?</Link></p>
      {import.meta.env.VITE_CLERK_PUBLISHABLE_KEY && <DemoAccess onError={setError} />}
    </AuthShell>
  );
}
