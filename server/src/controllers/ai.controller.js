import * as svc from '../services/ai.service.js';

export const status = async (req, res) => res.json(await svc.status(req.auth));
export const chat = async (req, res) => res.json(await svc.chat(req.auth, req.body, req.ip));
export const sessions = async (req, res) => res.json(await svc.listSessions(req.auth));
export const messages = async (req, res) => res.json(await svc.sessionMessages(req.auth, req.params.id));
