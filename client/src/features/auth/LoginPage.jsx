import { useState } from 'react';
import DemoAccess from './DemoAccess.jsx';
import { DEMO_NOTICE, errorMessage } from '../../services/api.js';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from './AuthContext.jsx';
import AuthShell, { Field, TextInput, PasswordInput, SubmitButton, FormAlert } from './AuthShell.jsx';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address, like name@gmail.com'),
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().optional(),
});
// "Remember me" keeps only the email address on this computer; sign-in sessions work as before.
const REMEMBER_KEY = 'clinq_remember_email';

export default function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [error, setError] = useState('');
  // e.g. "Your 7-day free demo has ended…", left by the app when it signed the person out
  const [notice] = useState(() => { const n = sessionStorage.getItem(DEMO_NOTICE); sessionStorage.removeItem(DEMO_NOTICE); return n; });
  const saved = localStorage.getItem(REMEMBER_KEY) ?? '';
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), defaultValues: { email: saved, password: '', remember: Boolean(saved) },
  });

  if (user) return <Navigate to={location.state?.from ?? (user.isSuperAdmin ? '/admin' : '/dashboard')} replace />;

  const onSubmit = async ({ email, password, remember }) => {
    setError('');
    try {
      await login(email.trim(), password);
      if (remember) localStorage.setItem(REMEMBER_KEY, email.trim()); else localStorage.removeItem(REMEMBER_KEY);
    } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your clinic workspace.">
      {notice && <FormAlert tone="notice">{notice}</FormAlert>}
      {error && <FormAlert>{error}</FormAlert>}
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Email" id="login-email" error={errors.email?.message}>
          <TextInput id="login-email" type="email" inputMode="email" autoComplete="username" placeholder="name@gmail.com"
            autoFocus={!saved} invalid={!!errors.email} {...register('email')} />
        </Field>
        <Field label="Password" id="login-password" error={errors.password?.message}
          right={<Link to="/forgot-password" className="text-[13px] font-medium text-[#1f4f8a] no-underline hover:underline">Forgot password?</Link>}>
          <PasswordInput id="login-password" autoComplete="current-password" placeholder="Your password"
            autoFocus={!!saved} invalid={!!errors.password} {...register('password')} />
        </Field>
        <label className="mb-5 mt-1 flex w-fit cursor-pointer select-none items-center gap-2 text-[13px] text-[#3d3b4d]">
          <input type="checkbox" className="h-4 w-4 cursor-pointer accent-[#173d6c]" {...register('remember')} />
          Remember me
        </label>
        <SubmitButton busy={isSubmitting} busyText="Signing in…">Sign in</SubmitButton>
      </form>
      {import.meta.env.VITE_CLERK_PUBLISHABLE_KEY && <DemoAccess onError={setError} />}
    </AuthShell>
  );
}
