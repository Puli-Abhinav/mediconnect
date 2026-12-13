const { z } = require('zod');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const customParseFormat = require('dayjs/plugin/customParseFormat');
const appointmentsDb = require('../db/appointments');
const slotsDb = require('../db/slots');
const { notifySafely } = require('../utils/notify');
const { auditSafely } = require('../utils/audit');
const {
  HOSPITAL_TIMEZONE,
  isValidSlot,
  isValidCalendarDate,
} = require('../utils/slots');
const {
  sendValidationError,
  sendZodValidationError,
  getBodyObject,
} = require('../utils/validation');

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE_LIMIT = 50;
const MAX_PG_INT = 2147483647;
const MAX_SAFE_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_LIMIT);
const VALID_APPOINTMENT_STATUSES = new Set(['BOOKED', 'COMPLETED', 'CANCELLED']);

const createAppointmentSchema = z.object({
  doctorId: z
    .number({ error: 'Doctor ID is required' })
    .int('Doctor ID must be a positive integer')
    .positive('Doctor ID must be a positive integer')
    .max(MAX_PG_INT, 'Doctor ID is invalid'),
  date: z
    .string({ error: 'Date is required' })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((val) => isValidCalendarDate(val), {
      message: 'Date must be a valid calendar date',
    }),
  timeSlot: z
    .string({ error: 'Time slot is required' })
    .trim()
    .refine((val) => isValidSlot(val), {
      message: 'Time slot must be a valid 30-minute slot between 10:00 and 16:30',
    }),
  reason: z
    .string({ error: 'Reason must be a string' })
    .trim()
    .max(500, 'Reason must be at most 500 characters')
    .nullable()
    .optional(),
});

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

function sendInvalidStatusTransition(res, message) {
  return res.status(400).json({
    error: {
      code: 'INVALID_STATUS_TRANSITION',
      message,
    },
  });
}

/**
 * Validate :id, load the appointment, verify ownership, and ensure status === 'BOOKED'.
 * Sends the appropriate error response and returns null if any check fails.
 */
async function resolveOwnedBookedAppointment(req, res, { ownerRole, invalidStatusMessage }) {
  const appointmentId = parsePositiveInt(req.params.id, MAX_PG_INT);
  if (!appointmentId) {
    sendValidationError(res, [
      { field: 'id', message: 'Appointment id must be a positive integer' },
    ]);
    return null;
  }

  const record = await appointmentsDb.findAppointmentById(appointmentId);
  if (!record) {
    res.status(404).json({
      error: {
        code: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      },
    });
    return null;
  }

  const ownerUserId =
    ownerRole === 'DOCTOR' ? record.doctorUserId : record.appointment.patientId;
  if (ownerUserId !== req.user.id) {
    await auditSafely({
      userId: req.user.id,
      action: 'ACCESS_DENIED',
      resourceType: 'APPOINTMENT',
      resourceId: appointmentId,
      outcome: 'DENIED',
    });
    res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action',
      },
    });
    return null;
  }

  if (record.appointment.status !== 'BOOKED') {
    sendInvalidStatusTransition(res, invalidStatusMessage);
    return null;
  }

  return record.appointment;
}

/**
 * Handle POST /api/appointments (PATIENT only) to book a future slot (FR-11, FR-12).
 */
async function createAppointment(req, res, next) {
  try {
    const body = getBodyObject(req);
    if (!body) {
      return sendValidationError(res, [
        { field: 'body', message: 'Request body must be a JSON object' },
      ]);
    }

    const parsed = createAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const { doctorId, date, timeSlot, reason } = parsed.data;

    // FR-11: Reject bookings for today or any past calendar date in Asia/Kolkata.
    const appointmentDateIst = dayjs.tz(date, 'YYYY-MM-DD', HOSPITAL_TIMEZONE);
    const nowIst = dayjs().tz(HOSPITAL_TIMEZONE);
    if (!appointmentDateIst.isAfter(nowIst, 'day')) {
      return sendValidationError(res, [
        {
          field: 'date',
          message: 'Appointment date must be a future date',
        },
      ]);
    }

    const doctor = await slotsDb.findActiveDoctorById(doctorId);
    if (!doctor) {
      return res.status(404).json({
        error: {
          code: 'DOCTOR_NOT_FOUND',
          message: 'Doctor not found',
        },
      });
    }

    const normalizedReason = reason ? reason : null;

    const appointment = await appointmentsDb.createAppointment({
      patientId: req.user.id,
      doctorId,
      date,
      timeSlot,
      reason: normalizedReason,
    });

    const createdRecord = await appointmentsDb.findAppointmentById(appointment.id).catch(() => null);
    await auditSafely({
      userId: req.user.id,
      action: 'APPOINTMENT_BOOKED',
      resourceType: 'APPOINTMENT',
      resourceId: appointment.id,
      outcome: 'SUCCESS',
    });
    await notifySafely({
      userId: req.user.id,
      type: 'APPOINTMENT_BOOKED',
      message: `Appointment booked with ${appointment.doctorName} on ${appointment.date} at ${appointment.timeSlot}.`,
    });
    if (createdRecord && createdRecord.doctorUserId) {
      await notifySafely({
        userId: createdRecord.doctorUserId,
        type: 'APPOINTMENT_BOOKED',
        message: `New appointment booked by ${appointment.patientName} on ${appointment.date} at ${appointment.timeSlot}.`,
      });
    }

    return res.status(201).json({ appointment });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'SLOT_ALREADY_BOOKED',
          message: 'This time slot is already booked for the selected doctor and date',
        },
      });
    }

    if (err && err.code === '23503') {
      return res.status(404).json({
        error: {
          code: 'DOCTOR_NOT_FOUND',
          message: 'Doctor not found',
        },
      });
    }

    return next(err);
  }
}

/**
 * Handle GET /api/appointments/my (PATIENT or DOCTOR) with pagination and status filtering.
 */
async function listMyAppointments(req, res, next) {
  try {
    const details = [];

    let page = DEFAULT_PAGE;
    if (req.query.page !== undefined) {
      const parsedPage = parsePositiveInt(req.query.page, MAX_SAFE_PAGE);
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
    if (req.query.limit !== undefined) {
      const parsedLimit = parsePositiveInt(req.query.limit, null);
      if (parsedLimit === null) {
        details.push({
          field: 'limit',
          message: 'limit must be a positive integer',
        });
      } else {
        limit = Math.min(parsedLimit, MAX_PAGE_LIMIT);
      }
    }

    let status = null;
    if (req.query.status !== undefined) {
      if (typeof req.query.status !== 'string') {
        details.push({
          field: 'status',
          message: 'status must be one of BOOKED, COMPLETED, CANCELLED',
        });
      } else {
        const trimmedStatus = req.query.status.trim();
        if (!VALID_APPOINTMENT_STATUSES.has(trimmedStatus)) {
          details.push({
            field: 'status',
            message: 'status must be one of BOOKED, COMPLETED, CANCELLED',
          });
        } else {
          status = trimmedStatus;
        }
      }
    }

    if (details.length > 0) {
      return sendValidationError(res, details);
    }

    const result = await appointmentsDb.listAppointmentsForUser({
      userId: req.user.id,
      role: req.user.role,
      status,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle PATCH /api/appointments/:id/cancel (PATIENT owner only, > 2h cutoff — FR-13, FR-15).
 */
async function cancelAppointment(req, res, next) {
  try {
    const appointment = await resolveOwnedBookedAppointment(req, res, {
      ownerRole: 'PATIENT',
      invalidStatusMessage: 'Only BOOKED appointments can be cancelled',
    });
    if (!appointment) {
      return undefined;
    }

    const appointmentStartIst = dayjs.tz(
      `${appointment.date} ${appointment.timeSlot}`,
      'YYYY-MM-DD HH:mm',
      HOSPITAL_TIMEZONE
    );
    const nowIst = dayjs().tz(HOSPITAL_TIMEZONE);

    // FR-13: Start time must be strictly more than 2 hours (> 120 minutes) from now in IST.
    if (!appointmentStartIst.isAfter(nowIst.add(2, 'hour'))) {
      return res.status(400).json({
        error: {
          code: 'CANCELLATION_WINDOW_CLOSED',
          message:
            'Appointments can only be cancelled more than 2 hours before the scheduled start time',
        },
      });
    }

    const updated = await appointmentsDb.transitionBookedAppointment(
      appointment.id,
      'CANCELLED'
    );
    if (!updated) {
      return sendInvalidStatusTransition(res, 'Only BOOKED appointments can be cancelled');
    }

    const cancelledRecord = await appointmentsDb.findAppointmentById(updated.id).catch(() => null);
    await auditSafely({
      userId: req.user.id,
      action: 'APPOINTMENT_CANCELLED',
      resourceType: 'APPOINTMENT',
      resourceId: updated.id,
      outcome: 'SUCCESS',
    });
    if (cancelledRecord && cancelledRecord.doctorUserId) {
      await notifySafely({
        userId: cancelledRecord.doctorUserId,
        type: 'APPOINTMENT_CANCELLED',
        message: `Appointment with ${updated.patientName} on ${updated.date} at ${updated.timeSlot} was cancelled.`,
      });
    }

    return res.status(200).json({ appointment: updated });
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle PATCH /api/appointments/:id/complete (assigned DOCTOR only — FR-14, FR-15).
 */
async function completeAppointment(req, res, next) {
  try {
    const appointment = await resolveOwnedBookedAppointment(req, res, {
      ownerRole: 'DOCTOR',
      invalidStatusMessage: 'Only BOOKED appointments can be marked as completed',
    });
    if (!appointment) {
      return undefined;
    }

    const updated = await appointmentsDb.transitionBookedAppointment(
      appointment.id,
      'COMPLETED'
    );
    if (!updated) {
      return sendInvalidStatusTransition(
        res,
        'Only BOOKED appointments can be marked as completed'
      );
    }

    await auditSafely({
      userId: req.user.id,
      action: 'APPOINTMENT_COMPLETED',
      resourceType: 'APPOINTMENT',
      resourceId: updated.id,
      outcome: 'SUCCESS',
    });

    await notifySafely({
      userId: updated.patientId,
      type: 'APPOINTMENT_COMPLETED',
      message: `Your appointment with ${updated.doctorName} on ${updated.date} at ${updated.timeSlot} was marked completed.`,
    });

    return res.status(200).json({ appointment: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createAppointment,
  listMyAppointments,
  cancelAppointment,
  completeAppointment,
};
