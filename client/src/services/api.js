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
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const { config, response } = error;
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

export const errorMessage = (e) => e?.response?.data?.error ?? 'Something went wrong. Please try again.';
