import axios from 'axios';

// Dev: Vite proxies /api -> http://localhost:4000. Prod/Electron: set VITE_API_URL. No secrets here.
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api', withCredentials: true });

// Access token lives in memory only; the refresh token is an httpOnly cookie.
let accessToken = null;
export const setAccessToken = (t) => { accessToken = t; };

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing = null;
// After something that uses up the free demo (a patient, a PDF, an AI question), the demo banner refreshes.
const COUNTS = /^\/(patients|ai\/chat|ai\/documents)/;
export const DEMO_NOTICE = 'auth_notice';

api.interceptors.response.use(
  (r) => {
    if (['post', 'delete'].includes(r.config.method) && COUNTS.test(r.config.url)) window.dispatchEvent(new Event('demo:refresh'));
    return r;
  },
  async (error) => {
    const { config, response } = error;
    // The free demo has ended: sign out and tell the person on the sign-in page.
    if (response?.status === 403 && response.data?.code === 'DEMO_EXPIRED') {
      sessionStorage.setItem(DEMO_NOTICE, response.data.error);
      setAccessToken(null);
      window.dispatchEvent(new Event('auth:expired'));
      return Promise.reject(error);
    }
    if (response?.status === 401 && config && !config._retry && !config.url.startsWith('/auth/')) {
      config._retry = true;
      refreshing ??= api.post('/auth/refresh').finally(() => { refreshing = null; });
      try {
        const { data } = await refreshing;
        setAccessToken(data.accessToken);
        return api(config);
      } catch { setAccessToken(null); window.dispatchEvent(new Event('auth:expired')); }
    }
    return Promise.reject(error);
  },
);

export const errorMessage = (e) => e?.response?.data?.error
  ?? (e?.response?.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.'
    : !e?.response && e?.request ? 'Cannot reach the server. Check your internet connection and try again.'
    : 'Something went wrong. Please try again.');
