import { pathToFileURL } from 'node:url';
import { app, pool, ensureBusinessSchema, getListenConfig } from './app.js';
import { closeMcpHost } from './mcp/host.js';

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const { host, port } = getListenConfig();
  const server = app.listen(port, host, () => {
    console.log(`Backend running on http://${host}:${port}`);
  });
  ensureBusinessSchema().then((ready) => {
    if (!ready) {
      console.warn('Backend started, but the retail database schema is unavailable.');
    }
  });
  process.on('SIGTERM', async () => {
    server.close();
    await closeMcpHost();
    await pool.end();
  });
}

export {
  app,
  pool,
  generateSqlQuery,
  retrieveRelevantContext,
  getListenConfig,
  getDatabaseConfig,
  ensureBusinessSchema,
  BUSINESS_SCHEMA_SQL,
  resolvePythonCommand,
} from './app.js';
