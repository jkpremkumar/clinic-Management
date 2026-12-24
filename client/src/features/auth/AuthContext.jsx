import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAccessToken } from '../../services/api.js';

const AuthContext = createContext(null);
// Every sign-in/out starts the AI assistant with an empty chat: forget any saved conversation ids.
const forgetAiChats = () => Object.keys(sessionStorage).filter((k) => k.startsWith('ai_session_')).forEach((k) => sessionStorage.removeItem(k));
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from the refresh cookie on page load.
  useEffect(() => {
    api.post('/auth/refresh')
      .then(({ data }) => { setAccessToken(data.accessToken); setUser(data.user); })
      .catch(() => {})
      .finally(() => setLoading(false));
    const expire = () => setUser(null);
    window.addEventListener('auth:expired', expire);
    return () => window.removeEventListener('auth:expired', expire);
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    forgetAiChats();
    setAccessToken(data.accessToken);
    setUser(data.user);
  }, []);

  // Free demo: Clerk's token (Google sign-in) is exchanged for a normal Clinq session.
  const loginWithGoogle = useCallback(async (token) => {
    const { data } = await api.post('/auth/google', { token });
    forgetAiChats();
    setAccessToken(data.accessToken);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    forgetAiChats();
    setAccessToken(null);
    setUser(null);
  }, []);

  const setUserName = useCallback((fullName) => setUser((u) => (u ? { ...u, fullName } : u)), []);
  const setClinicName = useCallback((clinicName) => setUser((u) => (u ? { ...u, clinicName } : u)), []);

  const value = useMemo(() => ({ user, loading, login, loginWithGoogle, logout, setClinicName, setUserName, isDoctor: user?.role === 'doctor' }), [user, loading, login, loginWithGoogle, logout, setClinicName, setUserName]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
