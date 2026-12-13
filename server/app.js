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

function normalizeOrigin(rawOrigin) {
  return rawOrigin.trim().replace(/\/+$/, '');
}

function getAllowedOrigins() {
  const raw = process.env.CLIENT_ORIGIN;
  if (raw && raw.trim()) {
    return raw
      .split(',')
      .map(normalizeOrigin)
      .filter((origin) => origin && origin !== '*');
  }
  if (process.env.NODE_ENV === 'production') {
    return [];
  }
  return ['http://localhost:5173'];
}

function buildCorsOptions() {
  const allowedOrigins = new Set(getAllowedOrigins());
  return {
    origin(origin, callback) {
      // Allow same-origin / non-browser requests (no Origin header).
      if (!origin) {
        return callback(null, true);
      }
      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}

function validateProductionConfig() {
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
      throw new Error('JWT_SECRET environment variable is required in production');
    }
  }
}

validateProductionConfig();

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

// Create the Express app instance separately from index.js so Supertest can test routes without starting a live server.
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(express.json({ limit: '100kb' }));
app.use(cors(buildCorsOptions()));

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

app.use((req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found',
    },
  });
});

// Handle malformed JSON request bodies and unexpected server errors with a consistent JSON shape.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds maximum allowed size',
      },
    });
  }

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
module.exports.buildCorsOptions = buildCorsOptions;
module.exports.validateProductionConfig = validateProductionConfig;
