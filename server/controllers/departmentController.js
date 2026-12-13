const { z } = require('zod');
const departmentsDb = require('../db/departments');
const { auditSafely } = require('../utils/audit');
const {
  MAX_PG_INT,
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
  parsePositiveInt,
} = require('../utils/validation');

const createDepartmentSchema = z.object({
  name: z
    .string({ error: 'Department name is required' })
    .trim()
    .min(2, 'Department name must be between 2 and 100 characters')
    .max(100, 'Department name must be between 2 and 100 characters'),
  description: z
    .string({ error: 'Description must be a string' })
    .trim()
    .nullable()
    .optional(),
});

const updateDepartmentSchema = z
  .object({
    name: z
      .string({ error: 'Department name must be a string' })
      .trim()
      .min(2, 'Department name must be between 2 and 100 characters')
      .max(100, 'Department name must be between 2 and 100 characters')
      .optional(),
    description: z
      .string({ error: 'Description must be a string' })
      .trim()
      .nullable()
      .optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined,
    {
      message: 'At least one updatable field (name or description) must be provided',
      path: ['body'],
    }
  );

function sendDuplicateDepartment(res) {
  return res.status(409).json({
    error: {
      code: 'DUPLICATE_DEPARTMENT',
      message: 'A department with this name already exists',
    },
  });
}

/**
 * Handle GET /api/departments to list all departments ordered alphabetically.
 */
async function listDepartments(req, res, next) {
  try {
    const departments = await departmentsDb.listDepartments();
    return res.status(200).json({ departments });
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle POST /api/departments (ADMIN only) to create a new department.
 */
async function createDepartment(req, res, next) {
  try {
    const body = getBodyObject(req);
    if (!body) {
      return sendValidationError(res, [
        { field: 'body', message: 'Request body must be a JSON object' },
      ]);
    }

    const parsed = createDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const { name, description } = parsed.data;

    const existing = await departmentsDb.findDepartmentByNameInsensitive(name);
    if (existing) {
      return sendDuplicateDepartment(res);
    }

    const department = await departmentsDb.createDepartment({
      name,
      description: description ?? null,
    });

    await auditSafely({
      userId: req.user.id,
      action: 'DEPARTMENT_CREATED',
      resourceType: 'DEPARTMENT',
      resourceId: department.id,
      outcome: 'SUCCESS',
    });

    return res.status(201).json({ department });
  } catch (err) {
    if (err && err.code === '23505') {
      return sendDuplicateDepartment(res);
    }
    return next(err);
  }
}

/**
 * Handle PATCH /api/departments/:id (ADMIN only) to update an existing department.
 */
async function updateDepartment(req, res, next) {
  try {
    const departmentId = parsePositiveInt(req.params.id, MAX_PG_INT);
    if (!departmentId) {
      return sendValidationError(res, [
        { field: 'id', message: 'Department id must be a positive integer' },
      ]);
    }

    const body = getBodyObject(req);
    if (!body) {
      return sendValidationError(res, [
        { field: 'body', message: 'Request body must be a JSON object' },
      ]);
    }

    const parsed = updateDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const existing = await departmentsDb.findDepartmentById(departmentId);
    if (!existing) {
      return res.status(404).json({
        error: {
          code: 'DEPARTMENT_NOT_FOUND',
          message: 'Department not found',
        },
      });
    }

    const { name, description } = parsed.data;

    if (name !== undefined) {
      const collision = await departmentsDb.findDepartmentByNameInsensitive(name, departmentId);
      if (collision) {
        return sendDuplicateDepartment(res);
      }
    }

    const department = await departmentsDb.updateDepartment(departmentId, {
      name,
      description,
    });

    if (!department) {
      return res.status(404).json({
        error: {
          code: 'DEPARTMENT_NOT_FOUND',
          message: 'Department not found',
        },
      });
    }

    await auditSafely({
      userId: req.user.id,
      action: 'DEPARTMENT_UPDATED',
      resourceType: 'DEPARTMENT',
      resourceId: department.id,
      outcome: 'SUCCESS',
    });

    return res.status(200).json({ department });
  } catch (err) {
    if (err && err.code === '23505') {
      return sendDuplicateDepartment(res);
    }
    return next(err);
  }
}

module.exports = {
  listDepartments,
  createDepartment,
  updateDepartment,
};
