const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const app = require('../app');
const db = require('../db');
const { HOSPITAL_TIMEZONE } = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const TEST_PASSWORD = 'Password123!';
const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];
const TEST_DEPARTMENT_NAME = 'FR11_15 Appointments Test Dept';

const TEST_USERS = {
  patient1: { name: 'FR11 Patient One', email: 'patient1@appointments.test.local', role: 'PATIENT', isActive: true },
  patient2: { name: 'FR11 Patient Two', email: 'patient2@appointments.test.local', role: 'PATIENT', isActive: true },
  admin: { name: 'FR11 Admin', email: 'admin@appointments.test.local', role: 'ADMIN', isActive: true },
  doctor1: { name: 'Dr. FR11 Active One', email: 'doctor1@appointments.test.local', role: 'DOCTOR', isActive: true },
  doctor2: { name: 'Dr. FR11 Active Two', email: 'doctor2@appointments.test.local', role: 'DOCTOR', isActive: true },
  inactiveDoctor: { name: 'Dr. FR11 Inactive', email: 'inactive.doc@appointments.test.local', role: 'DOCTOR', isActive: false },
};

const ALL_TEST_EMAILS = Object.values(TEST_USERS).map((u) => u.email);

function futureDateIst(daysAhead) {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(daysAhead, 'day').format('YYYY-MM-DD');
}

function todayDateIst() {
  return dayjs().tz(HOSPITAL_TIMEZONE).format('YYYY-MM-DD');
}

function pastDateIst(daysAgo) {
  return dayjs().tz(HOSPITAL_TIMEZONE).subtract(daysAgo, 'day').format('YYYY-MM-DD');
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function cleanTestData() {
  await db.query('DELETE FROM users WHERE email = ANY($1)', [ALL_TEST_EMAILS]);
  await db.query(
    `DELETE FROM departments
     WHERE name = $1
       AND name <> ALL($2)`,
    [TEST_DEPARTMENT_NAME, SEEDED_DEPARTMENTS]
  );
}

describe('FR-11 to FR-15: Appointments API (/api/appointments)', () => {
  let patient1;
  let patient2;
  let adminUser;
  let doctor1;
  let doctor2;
  let inactiveDoctor;
  let patient1Token;
  let patient2Token;
  let adminToken;
  let doctor1Token;
  let doctor2Token;
  let departmentId;

  beforeAll(async () => {
    await cleanTestData();

    const [passwordHash, deptRes] = await Promise.all([
      bcrypt.hash(TEST_PASSWORD, 10),
      db.query(
        `INSERT INTO departments (name, description)
         VALUES ($1, $2)
         RETURNING id`,
        [TEST_DEPARTMENT_NAME, 'Test department for FR-11 to FR-15']
      ),
    ]);
    departmentId = deptRes.rows[0].id;

    const userSpecs = Object.values(TEST_USERS);
    const userValues = [];
    const userPlaceholders = userSpecs.map((u, idx) => {
      const base = idx * 5;
      userValues.push(u.name, u.email, passwordHash, u.role, u.isActive);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
    });

    const usersRes = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ${userPlaceholders.join(', ')}
       RETURNING id, name, email, role`,
      userValues
    );

    const byEmail = new Map(usersRes.rows.map((u) => [u.email, u]));
    patient1 = byEmail.get(TEST_USERS.patient1.email);
    patient2 = byEmail.get(TEST_USERS.patient2.email);
    adminUser = byEmail.get(TEST_USERS.admin.email);
    const docUser1 = byEmail.get(TEST_USERS.doctor1.email);
    const docUser2 = byEmail.get(TEST_USERS.doctor2.email);
    const docUserInactive = byEmail.get(TEST_USERS.inactiveDoctor.email);

    const docsRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES
         ($1, $4, 'MD Cardiology', 10),
         ($2, $4, 'DM Neurology', 8),
         ($3, $4, 'MBBS', 4)
       RETURNING id, user_id`,
      [docUser1.id, docUser2.id, docUserInactive.id, departmentId]
    );

    const docByUserId = new Map(docsRes.rows.map((d) => [d.user_id, d]));
    doctor1 = { ...docByUserId.get(docUser1.id), user: docUser1 };
    doctor2 = { ...docByUserId.get(docUser2.id), user: docUser2 };
    inactiveDoctor = { ...docByUserId.get(docUserInactive.id), user: docUserInactive };

    patient1Token = signToken(patient1);
    patient2Token = signToken(patient2);
    adminToken = signToken(adminUser);
    doctor1Token = signToken(docUser1);
    doctor2Token = signToken(docUser2);
  });

  beforeEach(async () => {
    await db.query(
      `DELETE FROM appointments
       WHERE patient_id = ANY($1)
          OR doctor_id = ANY($2)`,
      [
        [patient1.id, patient2.id],
        [doctor1.id, doctor2.id, inactiveDoctor.id],
      ]
    );
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  describe('POST /api/appointments (FR-11, FR-12)', () => {
    it('books a valid future slot (201) and marks it BOOKED in GET /api/doctors/:id/slots', async () => {
      const targetDate = futureDateIst(3);

      const bookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '10:30',
          reason: '  Follow-up consultation  ',
        });

      expect(bookRes.status).toBe(201);
      expect(bookRes.body.appointment).toEqual({
        id: expect.any(Number),
        patientId: patient1.id,
        patientName: TEST_USERS.patient1.name,
        doctorId: doctor1.id,
        doctorName: TEST_USERS.doctor1.name,
        departmentId,
        departmentName: TEST_DEPARTMENT_NAME,
        date: targetDate,
        timeSlot: '10:30',
        reason: 'Follow-up consultation',
        status: 'BOOKED',
        createdAt: expect.any(String),
      });

      const slotsRes = await request(app)
        .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(slotsRes.status).toBe(200);
      const slot1030 = slotsRes.body.slots.find((s) => s.time === '10:30');
      expect(slot1030).toEqual({
        time: '10:30',
        available: false,
        reason: 'BOOKED',
      });
    });

    it('keeps newly booked appointments in BOOKED status in GET /api/appointments/my until assigned doctor calls /complete', async () => {
      const targetDate = futureDateIst(4);

      const bookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '13:30',
          reason: 'Lifecycle regression check',
        })
        .expect(201);

      const apptId = bookRes.body.appointment.id;
      expect(bookRes.body.appointment.status).toBe('BOOKED');

      const [myAllRes, myBookedRes, myCompletedBeforeRes] = await Promise.all([
        request(app)
          .get('/api/appointments/my')
          .set('Authorization', `Bearer ${patient1Token}`)
          .expect(200),
        request(app)
          .get('/api/appointments/my?status=BOOKED')
          .set('Authorization', `Bearer ${patient1Token}`)
          .expect(200),
        request(app)
          .get('/api/appointments/my?status=COMPLETED')
          .set('Authorization', `Bearer ${patient1Token}`)
          .expect(200),
      ]);

      expect(myAllRes.body.appointments.find((a) => a.id === apptId)?.status).toBe('BOOKED');
      expect(myBookedRes.body.appointments.find((a) => a.id === apptId)?.status).toBe('BOOKED');
      expect(myCompletedBeforeRes.body.appointments.some((a) => a.id === apptId)).toBe(false);

      const completeRes = await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`)
        .expect(200);
      expect(completeRes.body.appointment.status).toBe('COMPLETED');

      const [myBookedAfterRes, myCompletedAfterRes] = await Promise.all([
        request(app)
          .get('/api/appointments/my?status=BOOKED')
          .set('Authorization', `Bearer ${patient1Token}`)
          .expect(200),
        request(app)
          .get('/api/appointments/my?status=COMPLETED')
          .set('Authorization', `Bearer ${patient1Token}`)
          .expect(200),
      ]);

      expect(myBookedAfterRes.body.appointments.some((a) => a.id === apptId)).toBe(false);
      expect(myCompletedAfterRes.body.appointments.find((a) => a.id === apptId)?.status).toBe(
        'COMPLETED'
      );
    });

    it('stores null when reason is omitted or whitespace-only', async () => {
      const targetDate = futureDateIst(4);

      const res1 = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '11:00',
        });

      expect(res1.status).toBe(201);
      expect(res1.body.appointment.reason).toBeNull();

      const res2 = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '11:30',
          reason: '   ',
        });

      expect(res2.status).toBe(201);
      expect(res2.body.appointment.reason).toBeNull();
    });

    it('returns 409 SLOT_ALREADY_BOOKED for duplicate active booking on same doctor, date, and slot', async () => {
      const targetDate = futureDateIst(5);

      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '14:00',
          reason: 'First booking',
        })
        .expect(201);

      const dupRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient2Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '14:00',
          reason: 'Competing booking',
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body).toEqual({
        error: {
          code: 'SLOT_ALREADY_BOOKED',
          message: 'This time slot is already booked for the selected doctor and date',
        },
      });
    });

    it('returns 400 VALIDATION_ERROR when booking today, a past date, or invalid timeSlot/date/doctorId', async () => {
      const invalidPayloads = [
        { doctorId: doctor1.id, date: todayDateIst(), timeSlot: '10:00' },
        { doctorId: doctor1.id, date: pastDateIst(1), timeSlot: '10:00' },
        { doctorId: doctor1.id, date: futureDateIst(2), timeSlot: '10:15' },
        { doctorId: doctor1.id, date: futureDateIst(2), timeSlot: '17:00' },
        { doctorId: doctor1.id, date: '2026-02-30', timeSlot: '10:00' },
        { doctorId: 0, date: futureDateIst(2), timeSlot: '10:00' },
      ];

      for (const payload of invalidPayloads) {
        const res = await request(app)
          .post('/api/appointments')
          .set('Authorization', `Bearer ${patient1Token}`)
          .send(payload);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(Array.isArray(res.body.error.details)).toBe(true);
      }
    });

    it('returns 404 DOCTOR_NOT_FOUND for a non-existent or deactivated doctor', async () => {
      const targetDate = futureDateIst(6);

      const missingRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: 999999999,
          date: targetDate,
          timeSlot: '10:00',
        });

      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('DOCTOR_NOT_FOUND');

      const inactiveRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: inactiveDoctor.id,
          date: targetDate,
          timeSlot: '10:00',
        });

      expect(inactiveRes.status).toBe(404);
      expect(inactiveRes.body.error.code).toBe('DOCTOR_NOT_FOUND');
    });

    it('returns 403 FORBIDDEN for DOCTOR and ADMIN roles and 401 when unauthenticated', async () => {
      const payload = {
        doctorId: doctor1.id,
        date: futureDateIst(3),
        timeSlot: '15:00',
      };

      const unauthRes = await request(app).post('/api/appointments').send(payload);
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error.code).toBe('INVALID_TOKEN');

      for (const token of [doctor1Token, adminToken]) {
        const res = await request(app)
          .post('/api/appointments')
          .set('Authorization', `Bearer ${token}`)
          .send(payload);

        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    });
  });

  describe('PATCH /api/appointments/:id/cancel (FR-13, FR-15)', () => {
    it('allows patient to cancel own BOOKED appointment > 2 hours ahead and frees the slot for rebooking', async () => {
      const targetDate = futureDateIst(4);

      const createRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '12:00',
          reason: 'Initial booking',
        })
        .expect(201);

      const apptId = createRes.body.appointment.id;

      const cancelRes = await request(app)
        .patch(`/api/appointments/${apptId}/cancel`)
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.appointment.id).toBe(apptId);
      expect(cancelRes.body.appointment.status).toBe('CANCELLED');

      const slotsRes = await request(app)
        .get(`/api/doctors/${doctor1.id}/slots?date=${targetDate}`)
        .set('Authorization', `Bearer ${patient2Token}`)
        .expect(200);

      const slot1200 = slotsRes.body.slots.find((s) => s.time === '12:00');
      expect(slot1200).toEqual({
        time: '12:00',
        available: true,
        reason: null,
      });

      const rebookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient2Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '12:00',
          reason: 'Rebooked slot',
        });

      expect(rebookRes.status).toBe(201);
      expect(rebookRes.body.appointment.status).toBe('BOOKED');
      expect(rebookRes.body.appointment.patientId).toBe(patient2.id);
    });

    it('rejects cancellation <= 2 hours before scheduled start time with 400 CANCELLATION_WINDOW_CLOSED', async () => {
      const targetDate = futureDateIst(2);

      const insertRes = await db.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
         VALUES ($1, $2, $3::date, '14:00', 'BOOKED')
         RETURNING id`,
        [patient1.id, doctor1.id, targetDate]
      );
      const apptId = insertRes.rows[0].id;

      jest.useFakeTimers({
        doNotFake: [
          'nextTick',
          'setImmediate',
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'hrtime',
          'performance',
          'queueMicrotask',
        ],
      });

      try {
        // Exactly 2 hours (120 minutes) before 14:00 IST -> rejected.
        jest.setSystemTime(new Date(`${targetDate}T12:00:00+05:30`));
        const exactToken = signToken(patient1);

        const exactRes = await request(app)
          .patch(`/api/appointments/${apptId}/cancel`)
          .set('Authorization', `Bearer ${exactToken}`);

        expect(exactRes.status).toBe(400);
        expect(exactRes.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');

        // 90 minutes before 14:00 IST -> rejected.
        jest.setSystemTime(new Date(`${targetDate}T12:30:00+05:30`));
        const lateToken = signToken(patient1);

        const lateRes = await request(app)
          .patch(`/api/appointments/${apptId}/cancel`)
          .set('Authorization', `Bearer ${lateToken}`);

        expect(lateRes.status).toBe(400);
        expect(lateRes.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');
      } finally {
        jest.useRealTimers();
      }
    });

    it('rejects cancelling another patient appointment with 403 FORBIDDEN', async () => {
      const targetDate = futureDateIst(4);

      const createRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '15:30',
        })
        .expect(201);

      const res = await request(app)
        .patch(`/api/appointments/${createRes.body.appointment.id}/cancel`)
        .set('Authorization', `Bearer ${patient2Token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('PATCH /api/appointments/:id/complete & status transitions (FR-14, FR-15)', () => {
    it('allows assigned doctor to complete BOOKED appointment (200) and rejects other doctors (403)', async () => {
      const targetDate = futureDateIst(3);

      const createRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '13:00',
        })
        .expect(201);

      const apptId = createRes.body.appointment.id;

      const otherDocRes = await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${doctor2Token}`);

      expect(otherDocRes.status).toBe(403);
      expect(otherDocRes.body.error.code).toBe('FORBIDDEN');

      const patientTryRes = await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(patientTryRes.status).toBe(403);
      expect(patientTryRes.body.error.code).toBe('FORBIDDEN');

      const completeRes = await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`);

      expect(completeRes.status).toBe(200);
      expect(completeRes.body.appointment.id).toBe(apptId);
      expect(completeRes.body.appointment.status).toBe('COMPLETED');
    });

    it('rejects invalid status transitions (COMPLETED->CANCELLED, CANCELLED->COMPLETED, COMPLETED->COMPLETED)', async () => {
      const targetDate = futureDateIst(5);

      const completedRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '10:00',
        })
        .expect(201);
      const completedId = completedRes.body.appointment.id;

      await request(app)
        .patch(`/api/appointments/${completedId}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`)
        .expect(200);

      // COMPLETED -> CANCELLED
      const compToCancel = await request(app)
        .patch(`/api/appointments/${completedId}/cancel`)
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(compToCancel.status).toBe(400);
      expect(compToCancel.body.error.code).toBe('INVALID_STATUS_TRANSITION');

      // COMPLETED -> COMPLETED
      const compToComp = await request(app)
        .patch(`/api/appointments/${completedId}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`);
      expect(compToComp.status).toBe(400);
      expect(compToComp.body.error.code).toBe('INVALID_STATUS_TRANSITION');

      const cancelledRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: targetDate,
          timeSlot: '10:30',
        })
        .expect(201);
      const cancelledId = cancelledRes.body.appointment.id;

      await request(app)
        .patch(`/api/appointments/${cancelledId}/cancel`)
        .set('Authorization', `Bearer ${patient1Token}`)
        .expect(200);

      // CANCELLED -> COMPLETED
      const cancelToComp = await request(app)
        .patch(`/api/appointments/${cancelledId}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`);
      expect(cancelToComp.status).toBe(400);
      expect(cancelToComp.body.error.code).toBe('INVALID_STATUS_TRANSITION');
    });

    it('returns 400 VALIDATION_ERROR for non-integer id and 404 APPOINTMENT_NOT_FOUND for missing id', async () => {
      const badIdRes = await request(app)
        .patch('/api/appointments/abc/cancel')
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');

      const notFoundRes = await request(app)
        .patch('/api/appointments/999999999/complete')
        .set('Authorization', `Bearer ${doctor1Token}`);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.error.code).toBe('APPOINTMENT_NOT_FOUND');
    });
  });

  describe('GET /api/appointments/my', () => {
    it('returns only the logged-in patient or doctor appointments with pagination and status filtering', async () => {
      const d1 = futureDateIst(2);
      const d2 = futureDateIst(3);
      const d3 = futureDateIst(4);

      const b1 = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({ doctorId: doctor1.id, date: d1, timeSlot: '10:00', reason: 'P1 D1' })
        .expect(201);
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({ doctorId: doctor1.id, date: d2, timeSlot: '11:00', reason: 'P1 D2' })
        .expect(201);
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({ doctorId: doctor2.id, date: d3, timeSlot: '12:00', reason: 'P1 Doc2' })
        .expect(201);
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient2Token}`)
        .send({ doctorId: doctor1.id, date: d3, timeSlot: '13:00', reason: 'P2 D1' })
        .expect(201);

      await request(app)
        .patch(`/api/appointments/${b1.body.appointment.id}/complete`)
        .set('Authorization', `Bearer ${doctor1Token}`)
        .expect(200);

      // Patient 1 page 1 (limit 2) -> sees only Patient 1's 3 appointments ordered by date DESC
      const p1Page1 = await request(app)
        .get('/api/appointments/my?page=1&limit=2')
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(p1Page1.status).toBe(200);
      expect(p1Page1.body.appointments).toHaveLength(2);
      expect(p1Page1.body.appointments.every((a) => a.patientId === patient1.id)).toBe(true);
      expect(p1Page1.body.appointments.map((a) => a.date)).toEqual([d3, d2]);
      expect(p1Page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      // Patient 1 filtered by COMPLETED
      const p1Completed = await request(app)
        .get('/api/appointments/my?status=COMPLETED')
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(p1Completed.status).toBe(200);
      expect(p1Completed.body.appointments).toHaveLength(1);
      expect(p1Completed.body.appointments[0].id).toBe(b1.body.appointment.id);

      // Doctor 1 -> sees Patient 2 (d3), Patient 1 (d2), Patient 1 (d1), never Doc 2's appointment
      const doc1Res = await request(app)
        .get('/api/appointments/my')
        .set('Authorization', `Bearer ${doctor1Token}`);

      expect(doc1Res.status).toBe(200);
      expect(doc1Res.body.appointments).toHaveLength(3);
      expect(doc1Res.body.appointments.every((a) => a.doctorId === doctor1.id)).toBe(true);
      expect(doc1Res.body.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 3,
        totalPages: 1,
      });

      // ADMIN is rejected with 403 FORBIDDEN
      const adminRes = await request(app)
        .get('/api/appointments/my')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(403);
      expect(adminRes.body.error.code).toBe('FORBIDDEN');

      // Invalid status/pagination returns 400 VALIDATION_ERROR
      const badQueryRes = await request(app)
        .get('/api/appointments/my?page=0&status=PENDING')
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(badQueryRes.status).toBe(400);
      expect(badQueryRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
