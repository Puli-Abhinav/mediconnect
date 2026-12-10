const { z } = require('zod');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const usersDb = require('../db/users');

const BCRYPT_SALT_ROUNDS = 10;

// Unknown keys (such as "role") are stripped by default so clients can never pick a role.
const registerSchema = z.object({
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
});

const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .email('Invalid email format')
    .toLowerCase(),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required'),
});

function sendValidationError(res, zodError) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: zodError.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    },
  });
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Handle POST /api/auth/register to create a new PATIENT account.
 */
async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendValidationError(res, parsed.error);
    }

    const { name, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const user = await usersDb.createPatientUser({ name, email, passwordHash });

    return res.status(201).json({ user });
  } catch (err) {
    // Rely on PostgreSQL's UNIQUE constraint (23505) to avoid check-then-insert race conditions.
    if (err && err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists',
        },
      });
    }
    return next(err);
  }
}

/**
 * Handle POST /api/auth/login to authenticate a user and issue a short-lived JWT.
 */
async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendValidationError(res, parsed.error);
    }

    const { email, password } = parsed.data;
    const user = await usersDb.findUserByEmail(email);

    if (!user) {
      return res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        },
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        },
      });
    }

    if (user.isActive !== true) {
      return res.status(403).json({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Account is deactivated',
        },
      });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not configured');
    }

    const token = jwt.sign(
      { sub: user.id, id: user.id, role: user.role },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    );

    return res.status(200).json({
      token,
      user: toPublicUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle GET /api/auth/me to return the authenticated user's profile.
 */
async function me(req, res, next) {
  try {
    const user = await usersDb.findUserById(req.user.id);
    if (!user) {
      return res.status(401).json({
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid or expired token',
        },
      });
    }

    if (user.isActive !== true) {
      return res.status(403).json({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Account is deactivated',
        },
      });
    }

    return res.status(200).json({
      user: toPublicUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  me,
};
