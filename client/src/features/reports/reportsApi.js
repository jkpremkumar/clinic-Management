import { api } from '../../services/api.js';

export const getSummary = () => api.get('/reports/summary').then((r) => r.data);
export const getMonthly = (months = 12) => api.get('/reports/monthly', { params: { months } }).then((r) => r.data);
export const getRegistrations = (params) => api.get('/reports/patient-registrations', { params }).then((r) => r.data);
export const downloadRegistrationsCsv = async (params) => {
  const res = await api.get('/reports/patient-registrations/export', { params, responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: `patient-registrations-${params.month ?? 'all'}.csv` });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};
