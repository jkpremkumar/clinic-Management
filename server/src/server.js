import { env } from './config/env.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

createApp().listen(env.port, () => logger.info(`API listening on http://localhost:${env.port}`));
