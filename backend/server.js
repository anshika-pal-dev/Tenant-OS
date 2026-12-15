const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const { connectMasterDb, disconnectMasterDb } = require('./config/masterDb');
require('./models/Tenant');
require('./models/User');
const app = require('./app');

const PORT = process.env.PORT || 5000;
const MASTER_DB_URI = process.env.MASTER_DB_URI;

/**
 * Connects to the Master DB when configured and starts the HTTP server.
 *
 * @returns {Promise<import('http').Server>}
 */
async function startServer() {
  if (MASTER_DB_URI) {
    try {
      await connectMasterDb(MASTER_DB_URI);
    } catch (error) {
      console.error('[Server] Master DB connection error:', error.message);
    }
  }

  const server = app.listen(PORT, () => {
    console.log(`[Server] TenantOS backend listening on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[Server] ${signal} received, closing gracefully...`);
    server.close(async () => {
      await disconnectMasterDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
