import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../../services/api.js';
import AuthShell, { Field, btnCls, inputCls } from './AuthShell.jsx';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ done: false, error: '', devToken: null });

  const submit = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setState({ done: true, error: '', devToken: data.devToken ?? null });
    } catch (err) { setState({ done: false, error: errorMessage(err), devToken: null }); }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we'll send a reset link.">
      {state.done ? (
        <div className="text-[13px]">
          <p className="rounded-lg bg-lavender p-3">If that email exists, a reset link has been sent.</p>
          {state.devToken && <p className="mt-3 text-xs text-muted">Dev mode (no email service yet): <Link className="text-primary" to={`/set-password?token=${state.devToken}`}>open reset link</Link></p>}
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field label="Email" id="fp-email"><input id="fp-email" className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {state.error && <p role="alert" className="mb-3 text-xs text-red-700">{state.error}</p>}
          <button className={btnCls}>Send reset link</button>
        </form>
      )}
      <p className="mb-0 mt-4 text-center text-xs"><Link className="text-primary" to="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}
