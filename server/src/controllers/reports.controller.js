import * as svc from '../services/reports.service.js';

export const summary = async (req, res) => res.json(await svc.summary(req.auth));
export const monthly = async (req, res) => res.json(await svc.monthly(req.auth, req.query.months));
export const registrations = async (req, res) => res.json(await svc.registrations(req.auth, req.query));
export const exportCsv = async (req, res) => {
  const month = req.query.month ?? 'all';
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="patient-registrations-${month}.csv"` });
  res.send(await svc.exportCsv(req.auth, req.query, req.ip));
};
