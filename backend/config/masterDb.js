const mongoose = require('mongoose');

let isConnected = false;

/**
 * Establishes a Mongoose connection to the Master Database using MASTER_DB_URI.
 * Safe to call multiple times; reuses the existing connection if already open.
 *
 * @param {string} [uri] - Optional MongoDB URI override (defaults to process.env.MASTER_DB_URI)
 * @returns {Promise<typeof mongoose>}
 */
async function connectMasterDb(uri = process.env.MASTER_DB_URI) {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!uri) {
    throw new Error('MASTER_DB_URI environment variable is not set.');
  }

  mongoose.connection.on('connected', () => {
    isConnected = true;
    console.log('[MasterDB] Connected to MongoDB');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[MasterDB] Connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('[MasterDB] Disconnected from MongoDB');
  });

  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  isConnected = true;
  return mongoose;
}

/**
 * Closes the Master Database connection cleanly (used in scripts and graceful shutdown).
 *
 * @returns {Promise<void>}
 */
async function disconnectMasterDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
  }
}

module.exports = {
  connectMasterDb,
  disconnectMasterDb,
};
