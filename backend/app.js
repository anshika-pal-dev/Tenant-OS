const express = require('express');
const cors = require('cors');
const tenantResolver = require('./middleware/tenantResolver');
const tenantDb = require('./middleware/tenantDb');
const { authRouter, meRouter } = require('./routes/auth');
const { tenantRouter, getTenantPublicHandler } = require('./routes/tenant');
const { flagsRouter } = require('./routes/flags');

/**
 * Builds the configured Express application instance.
 * Accepts an optional tenantMiddleware override for isolated tests.
 *
 * @param {object} [options]
 * @param {import('express').RequestHandler} [options.tenantMiddleware]
 * @param {import('express').RequestHandler} [options.tenantDbMiddleware]
 * @returns {import('express').Express}
 */
function createApp(options = {}) {
  const {
    tenantMiddleware = tenantResolver,
    tenantDbMiddleware = tenantDb,
  } = options;
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  /**
   * Public health check route used to verify the Express server is running.
   */
  app.get('/ping', (req, res) => {
    res.status(200).json({
      status: 'ok',
      message: 'pong',
      service: 'tenantos-backend',
      timestamp: new Date().toISOString(),
    });
  });

  // Public tenant info for login page (no tenant DB connection needed)
  app.get('/api/tenant/public', tenantMiddleware, getTenantPublicHandler);

  app.use('/api/auth', tenantMiddleware, tenantDbMiddleware, authRouter);
  app.use('/api/tenant', tenantMiddleware, tenantDbMiddleware, tenantRouter);
  app.use('/api/flags', tenantMiddleware, tenantDbMiddleware, flagsRouter);
  app.use('/api', tenantMiddleware, tenantDbMiddleware, meRouter);

  app.use((req, res) => {
    res.status(404).json({
      error: 'Not found',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error('[Server] Unhandled error:', err);
    res.status(err.status || 500).json({
      error: 'Internal server error',
      message: err.message || 'An unexpected error occurred',
    });
  });

  return app;
}

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;

