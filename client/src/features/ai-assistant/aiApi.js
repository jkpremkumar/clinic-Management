import { api } from '../../services/api.js';

export const getAiStatus = () => api.get('/ai/status').then((r) => r.data);
export const sendChat = (body) => api.post('/ai/chat', body).then((r) => r.data);
export const listSessions = () => api.get('/ai/sessions').then((r) => r.data);
export const deleteSession = (id) => api.delete(`/ai/sessions/${id}`);
export const getSessionMessages = (id) => api.get(`/ai/sessions/${id}/messages`).then((r) => r.data);

export const listBooks = () => api.get('/ai/documents').then((r) => r.data);
export const uploadBook = (file, onProgress) =>
  api.post(`/ai/documents?name=${encodeURIComponent(file.name)}`, file, {
    headers: { 'Content-Type': 'application/pdf' }, timeout: 0, maxBodyLength: Infinity,
    onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
  }).then((r) => r.data);
export const setBookActive = (id, active) => api.patch(`/ai/documents/${id}`, { active }).then((r) => r.data);
export const deleteBook = (id) => api.delete(`/ai/documents/${id}`);
