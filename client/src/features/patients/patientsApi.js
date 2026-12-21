import { api } from '../../services/api.js';

export const listPatients = (params) => api.get('/patients', { params }).then((r) => r.data);
export const getPatient = (id) => api.get(`/patients/${id}`).then((r) => r.data);
export const createPatient = (body) => api.post('/patients', body).then((r) => r.data);
export const updatePatient = (id, body) => api.patch(`/patients/${id}`, body).then((r) => r.data);
export const getPatientDocument = (id) => api.get(`/patients/${id}/document`).then((r) => r.data);
export const deletePatient = (id) => api.delete(`/patients/${id}`);
