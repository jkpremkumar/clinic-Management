import * as svc from '../services/patients.service.js';

export const create = async (req, res) => res.status(201).json(await svc.create(req.auth, req.body, req.ip));
export const list = async (req, res) => res.json(await svc.list(req.auth, req.query));
export const get = async (req, res) => res.json(await svc.get(req.auth, req.params.id));
export const update = async (req, res) => res.json(await svc.update(req.auth, req.params.id, req.body, req.ip));
export const document = async (req, res) => res.json(await svc.document(req.auth, req.params.id, req.ip));
export const remove = async (req, res) => { await svc.remove(req.auth, req.params.id, req.ip); res.status(204).end(); };
export const getWordNote = async (req, res) => res.json(await svc.getWordNote(req.auth, req.params.id));
export const saveWordNote = async (req, res) => res.json(await svc.saveWordNote(req.auth, req.params.id, req.body.content, req.ip));
