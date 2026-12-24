import * as auth from '../services/auth.service.js';
import * as users from '../repositories/users.repo.js';
import { env } from '../config/env.js';

const cookieOpts = { httpOnly: true, secure: env.isProduction, sameSite: 'strict', path: '/api/auth', maxAge: 7 * 864e5 };

export const login = async (req, res) => {
  const r = await auth.login(req.body, req.ip);
  res.cookie('refresh_token', r.refreshToken, cookieOpts);
  res.json({ accessToken: r.accessToken, user: r.user });
};
export const google = async (req, res) => {
  const r = await auth.loginWithClerk(req.body.token, req.ip);
  res.cookie('refresh_token', r.refreshToken, cookieOpts);
  res.json({ accessToken: r.accessToken, user: r.user, created: r.created });
};
export const refresh = async (req, res) => {
  const r = await auth.refresh(req.cookies.refresh_token);
  res.cookie('refresh_token', r.refreshToken, cookieOpts);
  res.json({ accessToken: r.accessToken, user: r.user });
};
export const updateProfile = async (req, res) => res.json(await auth.updateProfile(req.auth.userId, req.body));
export const changePassword = async (req, res) => {
  const r = await auth.changePassword(req.auth.userId, req.body);
  res.cookie('refresh_token', r.refreshToken, cookieOpts);
  res.json({ accessToken: r.accessToken, message: 'Password updated.' });
};
export const logout = async (req, res) => {
  await auth.logout(req.cookies.refresh_token);
  res.clearCookie('refresh_token', { ...cookieOpts, maxAge: undefined });
  res.status(204).end();
};
export const me = async (req, res) => res.json(await auth.profile(await users.findById(req.auth.userId)));
export const forgotPassword = async (req, res) =>
  res.json({ message: 'If that email exists, a reset link has been sent.', ...(await auth.forgotPassword(req.body.email)) });
export const resetPassword = async (req, res) => { await auth.resetPassword(req.body); res.json({ message: 'Password updated. You can now sign in.' }); };
