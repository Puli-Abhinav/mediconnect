const { z } = require('zod');
const slotsDb = require('../db/slots');
const {
  DAILY_SLOTS,
  isValidCalendarDate,
  isSlotInPast,
} = require('../utils/slots');
const { MAX_PG_INT, sendZodValidationError } = require('../utils/validation');

const getDoctorSlotsSchema = z.object({
  doctorId: z
    .string({ error: 'Doctor ID is required' })
    .regex(/^\d+$/, 'Doctor ID must be a positive integer')
    .transform(Number)
    .refine((n) => Number.isSafeInteger(n) && n > 0 && n <= MAX_PG_INT, {
      message: 'Doctor ID must be a positive integer',
    }),
  date: z
    .string({ error: 'Date query parameter is required' })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((val) => isValidCalendarDate(val), {
      message: 'Date must be a valid calendar date',
    }),
});

/**
 * Handle GET /api/doctors/:doctorId/slots?date=YYYY-MM-DD for any authenticated user.
 */
async function getDoctorSlots(req, res, next) {
  try {
    const parsed = getDoctorSlotsSchema.safeParse({
      doctorId: req.params.doctorId,
      date: req.query.date,
    });

    if (!parsed.success) {
      return sendZodValidationError(res, parsed.error);
    }

    const { doctorId, date } = parsed.data;

    const doctor = await slotsDb.findActiveDoctorById(doctorId);
    if (!doctor) {
      return res.status(404).json({
        error: {
          code: 'DOCTOR_NOT_FOUND',
          message: 'Doctor not found',
        },
      });
    }

    const takenSlots = await slotsDb.getTakenSlotsForDoctorAndDate(doctorId, date);
    const now = new Date();

    const slots = DAILY_SLOTS.map((time) => {
      if (isSlotInPast(date, time, now)) {
        return { time, available: false, reason: 'PAST' };
      }
      if (takenSlots.has(time)) {
        return { time, available: false, reason: 'BOOKED' };
      }
      return { time, available: true, reason: null };
    });

    return res.status(200).json({
      doctorId,
      date,
      slots,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDoctorSlots,
};
