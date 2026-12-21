import { api } from '../../services/api.js';

export const listVisits = (patientId) => api.get(`/patients/${patientId}/visits`).then((r) => r.data);
export const createVisit = (patientId, body) => api.post(`/patients/${patientId}/visits`, body).then((r) => r.data);
export const updateVisit = (patientId, visitId, body) => api.patch(`/patients/${patientId}/visits/${visitId}`, body).then((r) => r.data);

export const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
// The visit a quick "Edit" on the document should change: today's, if one exists.
export const todaysVisit = (visits) => visits.find((v) => v.visitDate === todayISO());
