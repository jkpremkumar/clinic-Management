import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../../services/api.js';
import AuthShell, { Field, btnCls, inputCls } from './AuthShell.jsx';

// Used for account activation (new staff/doctor) and password reset.
export default function SetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [state, setState] = useState({ done: false, error: '' });

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setState({ done: false, error: 'Passwords do not match' });
    try { await api.post('/auth/reset-password', { token, password }); setState({ done: true, error: '' }); }
    catch (err) { setState({ done: false, error: errorMessage(err) }); }
  };

  return (
    <AuthShell title="Set your password" subtitle="At least 10 characters, including a letter and a number.">
      {state.done ? (
        <p className="rounded-lg bg-lavender p-3 text-[13px]">Password saved. <Link className="font-semibold text-primary" to="/login">Sign in</Link></p>
      ) : (
        <form onSubmit={submit}>
          <Field label="New password" id="sp-new"><input id="sp-new" className={inputCls} type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Field label="Confirm password" id="sp-confirm"><input id="sp-confirm" className={inputCls} type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          {state.error && <p role="alert" className="mb-3 text-xs text-red-700">{state.error}</p>}
          <button className={btnCls} disabled={!token}>Save password</button>
          {!token && <p className="mt-2 text-xs text-red-700">This link is missing its token.</p>}
        </form>
      )}
    </AuthShell>
  );
}
