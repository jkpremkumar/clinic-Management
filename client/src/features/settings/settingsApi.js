import { api, setAccessToken } from '../../services/api.js';

export const getClinic = () => api.get('/clinics/current').then((r) => r.data);
export const updateClinic = (id, body) => api.patch(`/clinics/${id}`, body).then((r) => r.data);
export const updateMyName = (fullName) => api.patch('/auth/me', { fullName }).then((r) => r.data);
export const getMe = () => api.get('/auth/me').then((r) => r.data);
export const changePassword = async (body) => {
  const { data } = await api.post('/auth/change-password', body);
  setAccessToken(data.accessToken);   // this device keeps working; other devices are signed out
  return data;
};
