const { z } = require('zod');
const bcrypt = require('bcryptjs');
const doctorsDb = require('../db/doctors');
const { auditSafely } = require('../utils/audit');
const {
  BCRYPT_SALT_ROUNDS,
  MAX_PG_INT,
  userCredentialFields,
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
  parsePositiveInt,
  parsePaginationParams,
} = require('../utils/validation');

// Unknown keys (such as "role") are stripped by default; role is always DOCTOR.
const createDoctorSchema = z.object({
  ...userCredentialFields,
  departmentId: z
    .number({ error: 'Department ID is required' })
    .int('Department ID must be a positive integer')
    .positive('Department ID must be a positive integer')
    .max(MAX_PG_INT, 'Department ID is invalid'),
  qualification: z
    .string({ error: 'Qualification is required' })
    .trim()
    .min(2, 'Qualification must be between 2 and 100 characters')
    .max(100, 'Qualification must be between 2 and 100 characters'),
  experienceYears: z
    .number({ error: 'Experience years must be an integer between 0 and 60' })
    .int('Experience years must be an integer between 0 and 60')
    .min(0, 'Experience years must be between 0 and 60')
    .max(60, 'Experience years must be between 0 and 60')
    .nullable()
    .optional(),
});

/**
 * Handle POST /api/doctors (ADMIN only) to create a new DOCTOR account linked to a department.
 */
async function createDoctor(req, res, next) {
  try {
    const body = getBodyObject(req);
    if (!body) {
      return sendValidationError(res, [
        { field: 'body', message: 'Request body must be a JSON object' },
      ]);
    }

    const parsed = createDoctorSchema.safeParse(body);
    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const {
      name,
      email,
      password,
      departmentId,
      qualification,
      experienceYears,
    } = parsed.data;

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const doctor = await doctorsDb.createDoctorWithUser({
      name,
      email,
      passwordHash,
      departmentId,
      qualification,
      experienceYears,
    });

    await auditSafely({
      userId: req.user.id,
      action: 'DOCTOR_CREATED',
      resourceType: 'DOCTOR',
      resourceId: doctor.id,
      outcome: 'SUCCESS',
    });

    return res.status(201).json({ doctor });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists',
        },
      });
    }

    if (err && (err.appCode === 'DEPARTMENT_NOT_FOUND' || err.code === '23503')) {
      return res.status(400).json({
        error: {
          code: 'DEPARTMENT_NOT_FOUND',
          message: 'Selected department does not exist',
        },
      });
    }

    return next(err);
  }
}

/**
 * Handle GET /api/doctors for any active authenticated user to search, filter, and paginate doctors.
 */
async function listDoctors(req, res, next) {
  try {
    const { page, limit, details } = parsePaginationParams(req.query);

    const hasSearch = req.query.search !== undefined;
    const rawSearch = hasSearch ? req.query.search : req.query.q;
    let search = '';
    if (rawSearch !== undefined) {
      if (typeof rawSearch !== 'string') {
        details.push({
          field: hasSearch ? 'search' : 'q',
          message: 'Search query must be a string',
        });
      } else {
        search = rawSearch.trim();
      }
    }

    let departmentId = null;
    if (req.query.departmentId !== undefined) {
      departmentId = parsePositiveInt(req.query.departmentId, MAX_PG_INT);
      if (departmentId === null) {
        details.push({
          field: 'departmentId',
          message: 'departmentId must be a positive integer',
        });
      }
    }

    if (details.length > 0) {
      return sendValidationError(res, details);
    }

    const result = await doctorsDb.listDoctors({
      search,
      departmentId,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createDoctor,
  listDoctors,
};
