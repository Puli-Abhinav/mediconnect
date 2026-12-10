const { z } = require('zod');

const BCRYPT_SALT_ROUNDS = 10;

const userCredentialFields = {
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, 'Name must be between 1 and 100 characters')
    .max(100, 'Name must be between 1 and 100 characters'),
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .email('Invalid email format')
    .toLowerCase(),
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
};

function sendValidationError(res, details) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details,
    },
  });
}

function sendZodValidationError(res, zodError) {
  return sendValidationError(
    res,
    zodError.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }))
  );
}

function getBodyObject(req) {
  if (req.body === undefined) {
    return {};
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return null;
  }
  return req.body;
}

module.exports = {
  BCRYPT_SALT_ROUNDS,
  userCredentialFields,
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
};
