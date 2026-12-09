// Import the Express app separately from server startup so tests can run against app.js without opening a port.
const app = require('./app');

// Use the environment-assigned port in production/CI or fall back to 3000 for local development.
const PORT = process.env.PORT || 3000;

// Start listening for HTTP requests only in this entry point and log the active port for visibility.
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
