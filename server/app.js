// Load Express to build the HTTP application without binding a network port here so tests can import it cleanly.
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const departmentRoutes = require('./routes/departments');
const doctorRoutes = require('./routes/doctors');
const slotRoutes = require('./routes/slots');
const appointmentRoutes = require('./routes/appointments');
const recordRoutes = require('./routes/records');
const notificationRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin');

// Create the Express app instance separately from index.js so Supertest can test routes without starting a live server.
const app = express();

app.use(express.json());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);

// Expose a lightweight health-check endpoint so CI/CD pipelines and monitors can verify the service is responsive.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/doctors/:doctorId/slots', slotRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/records', recordRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);

// Handle malformed JSON request bodies and unexpected server errors with a consistent JSON shape.
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON request body',
        details: [],
      },
    });
  }

  // Never log request bodies or passwords, and never expose stack traces or SQL details to clients.
  console.error('Unhandled server error:', err && err.code ? err.code : 'INTERNAL_ERROR');
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An internal server error occurred',
    },
  });
});

// Export the configured app so index.js can start it and test suites can invoke it directly.
module.exports = app;
