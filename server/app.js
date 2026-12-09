// Load Express to build the HTTP application without binding a network port here so tests can import it cleanly.
const express = require('express');

// Create the Express app instance separately from index.js so Supertest can test routes without starting a live server.
const app = express();

// Expose a lightweight health-check endpoint so CI/CD pipelines and monitors can verify the service is responsive.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Export the configured app so index.js can start it and test suites can invoke it directly.
module.exports = app;
