const { z } = require('zod');
const bcrypt = require('bcryptjs');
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

/**
 * Handle POST /api/auth/register to create a new PATIENT account.
 */
async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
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

module.exports = {
  register,
};
