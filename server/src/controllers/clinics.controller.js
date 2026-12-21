import * as svc from '../services/clinics.service.js';

export const create = async (req, res) => res.status(201).json(await svc.createClinic(req.body, req.auth));
export const current = async (req, res) => res.json(await svc.getCurrent(req.auth));
export const update = async (req, res) => res.json(await svc.updateClinic(req.params.id, req.body, req.auth));
