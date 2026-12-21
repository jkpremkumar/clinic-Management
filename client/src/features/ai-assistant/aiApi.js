import { api } from '../../services/api.js';

export const getAiStatus = () => api.get('/ai/status').then((r) => r.data);
export const sendChat = (body) => api.post('/ai/chat', body).then((r) => r.data);
export const getSessionMessages = (id) => api.get(`/ai/sessions/${id}/messages`).then((r) => r.data);
