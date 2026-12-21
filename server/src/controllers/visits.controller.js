import * as svc from '../services/visits.service.js';

export const list = async (req, res) => res.json(await svc.list(req.auth, req.params.id));
export const get = async (req, res) => res.json(await svc.get(req.auth, req.params.id, req.params.visitId));
export const create = async (req, res) => res.status(201).json(await svc.create(req.auth, req.params.id, req.body, req.ip));
export const update = async (req, res) => res.json(await svc.update(req.auth, req.params.id, req.params.visitId, req.body, req.ip));
