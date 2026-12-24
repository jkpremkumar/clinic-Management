import * as svc from '../services/ai.service.js';

import * as books from '../ai/books.js';

export const listBooks = async (req, res) => res.json(await books.listBooks(req.auth));
export const uploadBook = async (req, res) => res.status(202).json(await books.uploadBook(req.auth, { buffer: req.body, name: req.query.name }, req.ip));
export const setBookActive = async (req, res) => res.json(await books.setBookActive(req.auth, req.params.id, req.body.active));
export const deleteBook = async (req, res) => { await books.deleteBook(req.auth, req.params.id, req.ip); res.status(204).end(); };
export const status = async (req, res) => res.json(await svc.status(req.auth));
export const chat = async (req, res) => res.json(await svc.chat(req.auth, req.body, req.ip));
export const sessions = async (req, res) => res.json(await svc.listSessions(req.auth));
export const deleteSession = async (req, res) => { await svc.deleteSession(req.auth, req.params.id); res.status(204).end(); };
export const messages = async (req, res) => res.json(await svc.sessionMessages(req.auth, req.params.id));
