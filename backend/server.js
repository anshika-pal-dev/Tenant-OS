const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env'), quiet: true });

const masterDb = require('./config/masterDb');
const {
  startIdleConnectionCleanup,
  stopIdleConnectionCleanup,
  closeAllTenantConnections,
} = require('./config/tenantConnections');
require('./models/Tenant');
require('./models/User');
const app = require('./app');

const PORT = process.env.PORT || 5000;
const MASTER_DB_URI = process.env.MASTER_DB_URI;

/**
 * Creates an idempotent shutdown handler that stops idle cleanup, closes the HTTP server,
 * closes all per-tenant DB connections, and disconnects from the Master DB.
 *
 * @param {import('http').Server} server
 * @param {object} [options]
 * @param {(code: number) => void} [options.onExit]
 * @returns {(signal: string) => Promise<void>}
 */
function createShutdownHandler(server, options = {}) {
  const { onExit = (code) => process.exit(code) } = options;
  let shuttingDown = false;

  return async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    console.log(`[Server] ${signal} received, closing gracefully...`);
    stopIdleConnectionCleanup();

    let exitCode = 0;
    try {
      await new Promise((resolve) => {
        if (server && typeof server.close === 'function') {
          server.close(() => resolve());
        } else {
          resolve();
        }
      });

      await closeAllTenantConnections();
      await masterDb.disconnectMasterDb();
    } catch (error) {
      console.error('[Server] Error during graceful shutdown:', error?.message || error);
      exitCode = 1;
    }

    onExit(exitCode);
  };
}

/**
 * Connects to the Master DB when configured, starts idle connection cleanup,
 * and starts the HTTP server.
 *
 * @returns {Promise<import('http').Server>}
 */
async function startServer() {
  if (MASTER_DB_URI) {
    try {
      await masterDb.connectMasterDb(MASTER_DB_URI);
    } catch (error) {
      console.error('[Server] Master DB connection error:', error.message);
    }
  }

  startIdleConnectionCleanup();

  const server = app.listen(PORT, () => {
    console.log(`[Server] TenantOS backend listening on port ${PORT}`);
  });

  const shutdown = createShutdownHandler(server);
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer, createShutdownHandler };
