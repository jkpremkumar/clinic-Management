import { query } from '../database/pool.js';

export const log = ({ clinicId = null, userId = null, action, entity = null, entityId = null, metadata = {}, ip = null }) =>
  query('INSERT INTO audit_logs(clinic_id,user_id,action,entity,entity_id,metadata,ip) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [clinicId, userId, action, entity, entityId, metadata, ip]);
