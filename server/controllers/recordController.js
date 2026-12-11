const { z } = require('zod');
const appointmentsDb = require('../db/appointments');
const recordsDb = require('../db/records');
const { notifySafely } = require('../utils/notify');
const { auditSafely } = require('../utils/audit');
const {
  MAX_PG_INT,
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
  parsePositiveInt,
  parsePaginationParams,
} = require('../utils/validation');

const createRecordSchema = z.object({
  appointmentId: z
    .number({ error: 'Appointment ID is required' })
    .int('Appointment ID must be a positive integer')
    .positive('Appointment ID must be a positive integer')
    .max(MAX_PG_INT, 'Appointment ID is invalid'),
  notes: z
    .string({ error: 'Notes are required' })
    .trim()
    .min(1, 'Notes must be between 1 and 5000 characters')
    .max(5000, 'Notes must be between 1 and 5000 characters'),
  prescription: z
    .string({ error: 'Prescription is required' })
    .trim()
    .min(1, 'Prescription must be between 1 and 5000 characters')
    .max(5000, 'Prescription must be between 1 and 5000 characters'),
});

/**
 * Handle POST /api/records (DOCTOR only) to add a medical record to a COMPLETED appointment (FR-16, FR-19).
 */
async function createRecord(req, res, next) {
  try {
    const body = getBodyObject(req);
    if (!body) {
      return sendValidationError(res, [
        { field: 'body', message: 'Request body must be a JSON object' },
      ]);
    }

    const parsed = createRecordSchema.safeParse(body);
    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const { appointmentId, notes, prescription } = parsed.data;

    const existing = await appointmentsDb.findAppointmentById(appointmentId);
    if (!existing) {
      return res.status(404).json({
        error: {
          code: 'APPOINTMENT_NOT_FOUND',
          message: 'Appointment not found',
        },
      });
    }

    if (existing.doctorUserId !== req.user.id) {
      await auditSafely({
        userId: req.user.id,
        action: 'ACCESS_DENIED',
        resourceType: 'APPOINTMENT',
        resourceId: appointmentId,
        outcome: 'DENIED',
      });
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    }

    if (existing.appointment.status !== 'COMPLETED') {
      return res.status(400).json({
        error: {
          code: 'APPOINTMENT_NOT_COMPLETED',
          message: 'Medical records can only be added to completed appointments',
        },
      });
    }

    const record = await recordsDb.createRecord({
      appointmentId,
      notes,
      prescription,
    });

    await auditSafely({
      userId: req.user.id,
      action: 'RECORD_CREATED',
      resourceType: 'MEDICAL_RECORD',
      resourceId: record.id,
      outcome: 'SUCCESS',
    });

    await notifySafely({
      userId: existing.appointment.patientId,
      type: 'RECORD_ADDED',
      message: `A medical record was added for your appointment with ${existing.appointment.doctorName} on ${existing.appointment.date} at ${existing.appointment.timeSlot}.`,
    });

    return res.status(201).json({ record });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'RECORD_ALREADY_EXISTS',
          message: 'A medical record already exists for this appointment',
        },
      });
    }

    return next(err);
  }
}

/**
 * Handle GET /api/records/my (PATIENT only) to list own paginated medical records (FR-17).
 */
async function listMyRecords(req, res, next) {
  try {
    const { page, limit, details } = parsePaginationParams(req.query);
    if (details.length > 0) {
      return sendValidationError(res, details);
    }

    const result = await recordsDb.listRecordsForPatient({
      patientId: req.user.id,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle GET /api/records/:id (owning PATIENT or authoring DOCTOR only) (FR-18).
 */
async function getRecordById(req, res, next) {
  try {
    const recordId = parsePositiveInt(req.params.id, MAX_PG_INT);
    if (!recordId) {
      return sendValidationError(res, [
        { field: 'id', message: 'Record id must be a positive integer' },
      ]);
    }

    const result = await recordsDb.findRecordById(recordId);
    if (!result) {
      return res.status(404).json({
        error: {
          code: 'RECORD_NOT_FOUND',
          message: 'Medical record not found',
        },
      });
    }

    if (req.user.id !== result.patientId && req.user.id !== result.doctorUserId) {
      await auditSafely({
        userId: req.user.id,
        action: 'ACCESS_DENIED',
        resourceType: 'MEDICAL_RECORD',
        resourceId: recordId,
        outcome: 'DENIED',
      });
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    }

    await auditSafely({
      userId: req.user.id,
      action: 'RECORD_VIEWED',
      resourceType: 'MEDICAL_RECORD',
      resourceId: recordId,
      outcome: 'SUCCESS',
    });

    return res.status(200).json({ record: result.record });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createRecord,
  listMyRecords,
  getRecordById,
};
