const { z } = require('zod');

const BCRYPT_SALT_ROUNDS = 10;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE_LIMIT = 50;
const MAX_PG_INT = 2147483647;
const MAX_SAFE_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_LIMIT);

const userCredentialFields = {
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, 'Name must be between 1 and 100 characters')
    .max(100, 'Name must be between 1 and 100 characters'),
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .max(254, 'Email must be at most 254 characters')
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

function parsePositiveInt(rawValue, max = MAX_PG_INT) {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || (max !== null && parsed > max)) {
    return null;
  }
  return parsed;
}

function parsePaginationParams(query) {
  const details = [];

  let page = DEFAULT_PAGE;
  if (query.page !== undefined) {
    const parsedPage = parsePositiveInt(query.page, MAX_SAFE_PAGE);
    if (parsedPage === null) {
      details.push({
        field: 'page',
        message: 'page must be a positive integer',
      });
    } else {
      page = parsedPage;
    }
  }

  let limit = DEFAULT_LIMIT;
  if (query.limit !== undefined) {
    const parsedLimit = parsePositiveInt(query.limit, null);
    if (parsedLimit === null) {
      details.push({
        field: 'limit',
        message: 'limit must be a positive integer',
      });
    } else {
      limit = Math.min(parsedLimit, MAX_PAGE_LIMIT);
    }
  }

  return { page, limit, details };
}

module.exports = {
  BCRYPT_SALT_ROUNDS,
  MAX_PG_INT,
  userCredentialFields,
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
  parsePositiveInt,
  parsePaginationParams,
};
