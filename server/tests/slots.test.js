const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const app = require('../app');
const db = require('../db');
const {
  HOSPITAL_TIMEZONE,
  DAILY_SLOTS,
  isValidSlot,
  isValidCalendarDate,
  isSlotInPast,
} = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const TEST_PASSWORD = 'Password123!';
const TEST_DEPARTMENT_NAME = 'FR9_10 Slots Test Dept';
const PATIENT_NAME = 'Privacy Sensitive Patient Name';

const TEST_EMAILS = [
  'patient@slots.test.local',
  'doctor1@slots.test.local',
  'doctor2@slots.test.local',
  'deactivated.doc@slots.test.local',
];

function futureDateIst(daysAhead) {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(daysAhead, 'day').format('YYYY-MM-DD');
}

function pastDateIst(daysAgo) {
  return dayjs().tz(HOSPITAL_TIMEZONE).subtract(daysAgo, 'day').format('YYYY-MM-DD');
}

async function cleanTestData() {
  await db.query('DELETE FROM users WHERE email = ANY($1)', [TEST_EMAILS]);
  await db.query('DELETE FROM departments WHERE name = $1', [TEST_DEPARTMENT_NAME]);
}

async function createUser({ name, email, role, passwordHash, isActive = true }) {
  const res = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role`,
    [name, email, passwordHash, role, isActive]
  );
  return res.rows[0];
}

async function createDoctor({ name, email, departmentId, passwordHash, isActive = true }) {
  const user = await createUser({ name, email, role: 'DOCTOR', passwordHash, isActive });
  const docRes = await db.query(
    `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, department_id`,
    [user.id, departmentId, 'MD General Medicine', 5]
  );
  return docRes.rows[0];
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

describe('FR-9: utils/slots.js unit tests', () => {
  it('generates exactly 14 slots from 10:00 to 16:30 in 30-minute steps', () => {
    expect(DAILY_SLOTS).toHaveLength(14);
    expect(DAILY_SLOTS[0]).toBe('10:00');
    expect(DAILY_SLOTS[DAILY_SLOTS.length - 1]).toBe('16:30');

    for (let i = 1; i < DAILY_SLOTS.length; i += 1) {
      const [prevH, prevM] = DAILY_SLOTS[i - 1].split(':').map(Number);
      const [currH, currM] = DAILY_SLOTS[i].split(':').map(Number);
      expect(currH * 60 + currM - (prevH * 60 + prevM)).toBe(30);
    }
  });

  it('isValidSlot accepts valid slots and rejects invalid ones', () => {
    expect(isValidSlot('10:30')).toBe(true);
    expect(isValidSlot('10:00')).toBe(true);
    expect(isValidSlot('16:30')).toBe(true);
    expect(isValidSlot('10:15')).toBe(false);
    expect(isValidSlot('17:00')).toBe(false);
    expect(isValidSlot('abc')).toBe(false);
    expect(isValidSlot('')).toBe(false);
    expect(isValidSlot(null)).toBe(false);
  });

  it('isValidCalendarDate strictly validates YYYY-MM-DD calendar dates', () => {
    expect(isValidCalendarDate('2026-12-15')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
    expect(isValidCalendarDate('15-12-2026')).toBe(false);
  });

  it('isSlotInPast evaluates slot start time against injected now in IST', () => {
    const nowIst1210 = new Date('2026-12-15T12:10:00+05:30');

    expect(isSlotInPast('2026-12-15', '12:00', nowIst1210)).toBe(true);
    expect(isSlotInPast('2026-12-15', '12:30', nowIst1210)).toBe(false);

    for (const slot of DAILY_SLOTS) {
      expect(isSlotInPast('2026-12-14', slot, nowIst1210)).toBe(true);
      expect(isSlotInPast('2026-12-16', slot, nowIst1210)).toBe(false);
    }
  });
});

describe('FR-10: GET /api/doctors/:id/slots', () => {
  let patientUser;
  let patientToken;
  let doctor1;
  let doctor2;
  let deactivatedDoctor;
  let departmentId;

  beforeAll(async () => {
    await cleanTestData();

    const [passwordHash, deptRes] = await Promise.all([
      bcrypt.hash(TEST_PASSWORD, 10),
      db.query(
        `INSERT INTO departments (name, description)
         VALUES ($1, $2)
         RETURNING id`,
        [TEST_DEPARTMENT_NAME, 'Test department for slots']
      ),
    ]);
    departmentId = deptRes.rows[0].id;

    [patientUser, doctor1, doctor2, deactivatedDoctor] = await Promise.all([
      createUser({
        name: PATIENT_NAME,
        email: 'patient@slots.test.local',
        role: 'PATIENT',
        passwordHash,
      }),
      createDoctor({
        name: 'Dr. Slots One',
        email: 'doctor1@slots.test.local',
        departmentId,
        passwordHash,
        isActive: true,
      }),
      createDoctor({
        name: 'Dr. Slots Two',
        email: 'doctor2@slots.test.local',
        departmentId,
        passwordHash,
        isActive: true,
      }),
      createDoctor({
        name: 'Dr. Slots Inactive',
        email: 'deactivated.doc@slots.test.local',
        departmentId,
        passwordHash,
        isActive: false,
      }),
    ]);

    patientToken = signToken(patientUser);
  });

  beforeEach(async () => {
    await db.query('DELETE FROM appointments WHERE doctor_id = ANY($1)', [
      [doctor1.id, doctor2.id, deactivatedDoctor.id],
    ]);
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  it('returns 14 available slots for a future date with no appointments', async () => {
    const targetDate = futureDateIst(7);

    const res = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.doctorId).toBe(doctor1.id);
    expect(res.body.date).toBe(targetDate);
    expect(res.body.slots).toHaveLength(14);
    expect(res.body.slots[0]).toEqual({ time: '10:00', available: true, reason: null });
    expect(res.body.slots[13]).toEqual({ time: '16:30', available: true, reason: null });
    expect(res.body.slots.every((s) => s.available === true && s.reason === null)).toBe(true);
  });

  it('returns all 14 slots as unavailable with reason PAST for a past date', async () => {
    const yesterday = pastDateIst(1);

    const res = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots?date=${yesterday}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.slots).toHaveLength(14);
    expect(res.body.slots.every((s) => s.available === false && s.reason === 'PAST')).toBe(true);
  });

  it('marks BOOKED and COMPLETED slots as unavailable (BOOKED) and leaves CANCELLED slots available', async () => {
    const targetDate = futureDateIst(10);

    await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
       VALUES
         ($1, $2, $3::date, '10:30', 'BOOKED'),
         ($1, $2, $3::date, '11:00', 'COMPLETED'),
         ($1, $2, $3::date, '11:30', 'CANCELLED')`,
      [patientUser.id, doctor1.id, targetDate]
    );

    const res = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);

    const byTime = new Map(res.body.slots.map((s) => [s.time, s]));
    expect(byTime.get('10:00')).toEqual({ time: '10:00', available: true, reason: null });
    expect(byTime.get('10:30')).toEqual({ time: '10:30', available: false, reason: 'BOOKED' });
    expect(byTime.get('11:00')).toEqual({ time: '11:00', available: false, reason: 'BOOKED' });
    expect(byTime.get('11:30')).toEqual({ time: '11:30', available: true, reason: null });
  });

  it('does not let another doctor’s appointment affect this doctor', async () => {
    const targetDate = futureDateIst(12);

    await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
       VALUES ($1, $2, $3::date, '10:30', 'BOOKED')`,
      [patientUser.id, doctor2.id, targetDate]
    );

    const res = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    const slot1030 = res.body.slots.find((s) => s.time === '10:30');
    expect(slot1030).toEqual({ time: '10:30', available: true, reason: null });
  });

  it('never leaks patient ids or names in the response', async () => {
    const targetDate = futureDateIst(14);

    await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status, reason)
       VALUES ($1, $2, $3::date, '14:00', 'BOOKED', 'Private symptom note')`,
      [patientUser.id, doctor1.id, targetDate]
    );

    const res = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain(PATIENT_NAME);
    expect(serialized).not.toContain('patient@slots.test.local');
    expect(serialized).not.toContain('Private symptom note');
    expect(serialized).not.toContain('patientId');
    expect(serialized).not.toContain('patient_id');
    for (const slot of res.body.slots) {
      expect(Object.keys(slot).sort()).toEqual(['available', 'reason', 'time']);
    }
  });

  it('returns 400 VALIDATION_ERROR for invalid or missing date and invalid doctorId', async () => {
    const invalidDates = ['2026-13-01', '2026-02-30', '15-12-2026', ''];

    for (const badDate of invalidDates) {
      const res = await request(app)
        .get(`/api/doctors/${doctor1.id}/slots?date=${badDate}`)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const missingDateRes = await request(app)
      .get(`/api/doctors/${doctor1.id}/slots`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(missingDateRes.status).toBe(400);
    expect(missingDateRes.body.error.code).toBe('VALIDATION_ERROR');

    const badDoctorIdRes = await request(app)
      .get(`/api/doctors/abc/slots?date=${futureDateIst(5)}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(badDoctorIdRes.status).toBe(400);
    expect(badDoctorIdRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 DOCTOR_NOT_FOUND for a non-existent or deactivated doctor', async () => {
    const targetDate = futureDateIst(8);

    const missingRes = await request(app)
      .get(`/api/doctors/999999999/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toEqual({
      error: {
        code: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      },
    });

    const inactiveRes = await request(app)
      .get(`/api/doctors/${deactivatedDoctor.id}/slots?date=${targetDate}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(inactiveRes.status).toBe(404);
    expect(inactiveRes.body).toEqual({
      error: {
        code: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      },
    });
  });

  it('returns 401 INVALID_TOKEN when no token is provided', async () => {
    const res = await request(app).get(
      `/api/doctors/${doctor1.id}/slots?date=${futureDateIst(5)}`
    );

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });
});
