const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * Health check route used to verify the Express server is running.
 */
app.get('/ping', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'pong',
    service: 'tenantos-backend',
    timestamp: new Date().toISOString(),
  });
});

module.exports = app;
