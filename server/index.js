const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '.env'),
  quiet: true,
});

// Fail fast before starting the HTTP server if critical secrets are missing.
if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
  console.error('Fatal startup error: JWT_SECRET environment variable is required.');
  process.exit(1);
}

if (process.env.NODE_ENV === 'production' && (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim())) {
  console.error('Fatal startup error: DATABASE_URL environment variable is required in production.');
  process.exit(1);
}

// Import the Express app separately from server startup so tests can run against app.js without opening a port.
const app = require('./app');

// Use the environment-assigned port in production/CI or fall back to 3000 for local development.
const PORT = process.env.PORT || 3000;

// Start listening for HTTP requests only in this entry point and log the active port for visibility.
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
