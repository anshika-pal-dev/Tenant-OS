const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const mongoose = require('mongoose');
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
      await mongoose.connect(MASTER_DB_URI, {
        serverSelectionTimeoutMS: 5000,
      });
      console.log('[Server] Connected to Master DB');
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
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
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
