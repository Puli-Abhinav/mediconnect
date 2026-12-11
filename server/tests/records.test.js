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
const TEST_DEPARTMENT_NAME = 'FR16_18 Records Test Dept';

const TEST_USERS = {
  patient1: { name: 'FR16 Patient One', email: 'patient1@records.test.local', role: 'PATIENT' },
  patient2: { name: 'FR16 Patient Two', email: 'patient2@records.test.local', role: 'PATIENT' },
  doctor1: { name: 'Dr. FR16 One', email: 'doctor1@records.test.local', role: 'DOCTOR' },
  doctor2: { name: 'Dr. FR16 Two', email: 'doctor2@records.test.local', role: 'DOCTOR' },
  admin: { name: 'FR16 Admin', email: 'admin@records.test.local', role: 'ADMIN' },
};

const ALL_TEST_EMAILS = Object.values(TEST_USERS).map((u) => u.email);

function futureDateIst(daysAhead) {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(daysAhead, 'day').format('YYYY-MM-DD');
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

async function createAppointmentInDb({ patientId, doctorId, date, timeSlot, status }) {
  const res = await db.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, reason, status)
     VALUES ($1, $2, $3::date, $4, 'Routine checkup', $5)
     RETURNING id`,
    [patientId, doctorId, date, timeSlot, status]
  );
  return res.rows[0].id;
}

describe('FR-16 to FR-18: Medical Records API (/api/records)', () => {
  let patient1;
  let patient2;
  let doctor1;
  let doctor2;
  let adminUser;
  let patient1Token;
  let patient2Token;
  let doctor1Token;
  let doctor2Token;
  let adminToken;
  let departmentId;

  beforeAll(async () => {
    await cleanTestData();

    const [passwordHash, deptRes] = await Promise.all([
      bcrypt.hash(TEST_PASSWORD, 10),
      db.query(
        `INSERT INTO departments (name, description)
         VALUES ($1, $2)
         RETURNING id`,
        [TEST_DEPARTMENT_NAME, 'Test department for FR-16 to FR-18']
      ),
    ]);
    departmentId = deptRes.rows[0].id;

    const specs = Object.values(TEST_USERS);
    const values = [];
    const placeholders = specs.map((u, i) => {
      const base = i * 4;
      values.push(u.name, u.email, passwordHash, u.role);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    });

    const usersRes = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ${placeholders.join(', ')}
       RETURNING id, name, email, role`,
      values
    );

    const byEmail = new Map(usersRes.rows.map((u) => [u.email, u]));
    patient1 = byEmail.get(TEST_USERS.patient1.email);
    patient2 = byEmail.get(TEST_USERS.patient2.email);
    adminUser = byEmail.get(TEST_USERS.admin.email);
    const docUser1 = byEmail.get(TEST_USERS.doctor1.email);
    const docUser2 = byEmail.get(TEST_USERS.doctor2.email);

    const docsRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES
         ($1, $3, 'MD Cardiology', 10),
         ($2, $3, 'DM Neurology', 7)
       RETURNING id, user_id`,
      [docUser1.id, docUser2.id, departmentId]
    );

    const docByUserId = new Map(docsRes.rows.map((d) => [d.user_id, d]));
    doctor1 = { ...docByUserId.get(docUser1.id), user: docUser1 };
    doctor2 = { ...docByUserId.get(docUser2.id), user: docUser2 };

    patient1Token = signToken(patient1);
    patient2Token = signToken(patient2);
    doctor1Token = signToken(docUser1);
    doctor2Token = signToken(docUser2);
    adminToken = signToken(adminUser);
  });

  beforeEach(async () => {
    await db.query(
      `DELETE FROM notifications WHERE user_id = ANY($1)`,
      [[patient1.id, patient2.id, doctor1.user.id, doctor2.user.id, adminUser.id]]
    );
    await db.query(
      `DELETE FROM appointments
       WHERE patient_id = ANY($1)
          OR doctor_id = ANY($2)`,
      [[patient1.id, patient2.id], [doctor1.id, doctor2.id]]
    );
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  describe('POST /api/records (FR-16)', () => {
    it('allows the assigned doctor to add a record to a COMPLETED appointment and returns 201', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(3),
        timeSlot: '10:00',
        status: 'COMPLETED',
      });

      const res = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId,
          notes: '  Blood pressure 120/80, normal sinus rhythm.  ',
          prescription: '  Tab Atorvastatin 10mg once daily at bedtime.  ',
        });

      expect(res.status).toBe(201);
      expect(res.body.record).toEqual({
        id: expect.any(Number),
        appointmentId,
        notes: 'Blood pressure 120/80, normal sinus rhythm.',
        prescription: 'Tab Atorvastatin 10mg once daily at bedtime.',
        createdAt: expect.any(String),
      });
    });

    it('rejects BOOKED or CANCELLED appointments with 400 APPOINTMENT_NOT_COMPLETED', async () => {
      const bookedId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(4),
        timeSlot: '10:30',
        status: 'BOOKED',
      });
      const cancelledId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(4),
        timeSlot: '11:00',
        status: 'CANCELLED',
      });

      for (const id of [bookedId, cancelledId]) {
        const res = await request(app)
          .post('/api/records')
          .set('Authorization', `Bearer ${doctor1Token}`)
          .send({
            appointmentId: id,
            notes: 'Clinical notes',
            prescription: 'Prescription text',
          });

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('APPOINTMENT_NOT_COMPLETED');
      }
    });

    it('returns 409 RECORD_ALREADY_EXISTS when adding a second record to the same appointment', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(5),
        timeSlot: '11:30',
        status: 'COMPLETED',
      });

      await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId,
          notes: 'First notes',
          prescription: 'First rx',
        })
        .expect(201);

      const dupRes = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId,
          notes: 'Second notes',
          prescription: 'Second rx',
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('RECORD_ALREADY_EXISTS');
    });

    it('returns 403 FORBIDDEN when another doctor tries to add a record', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(6),
        timeSlot: '12:00',
        status: 'COMPLETED',
      });

      const res = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor2Token}`)
        .send({
          appointmentId,
          notes: 'Unauthorized notes',
          prescription: 'Unauthorized rx',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 403 FORBIDDEN when a PATIENT tries POST /api/records', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(6),
        timeSlot: '12:30',
        status: 'COMPLETED',
      });

      const res = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          appointmentId,
          notes: 'Patient self notes',
          prescription: 'Patient self rx',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 400 VALIDATION_ERROR for invalid body and 404 APPOINTMENT_NOT_FOUND for missing appointment', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(6),
        timeSlot: '13:00',
        status: 'COMPLETED',
      });

      const invalidPayloads = [
        { appointmentId, prescription: 'Valid rx' },
        { appointmentId, notes: 'Valid notes', prescription: '   ' },
        { appointmentId, notes: 'a'.repeat(5001), prescription: 'Valid rx' },
        { appointmentId, notes: 'Valid notes', prescription: 'b'.repeat(5001) },
      ];

      for (const payload of invalidPayloads) {
        const res = await request(app)
          .post('/api/records')
          .set('Authorization', `Bearer ${doctor1Token}`)
          .send(payload);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }

      const missingRes = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId: 999999999,
          notes: 'Valid notes',
          prescription: 'Valid rx',
        });

      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('APPOINTMENT_NOT_FOUND');
    });
  });

  describe('GET /api/records/my (FR-17)', () => {
    it('returns only the authenticated patient’s own records, newest first, with pagination', async () => {
      const p1Appt1 = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(2),
        timeSlot: '10:00',
        status: 'COMPLETED',
      });
      const p1Appt2 = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor2.id,
        date: futureDateIst(3),
        timeSlot: '14:00',
        status: 'COMPLETED',
      });
      const p1Appt3 = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(4),
        timeSlot: '15:00',
        status: 'COMPLETED',
      });
      const p2Appt = await createAppointmentInDb({
        patientId: patient2.id,
        doctorId: doctor1.id,
        date: futureDateIst(4),
        timeSlot: '16:00',
        status: 'COMPLETED',
      });

      const r1 = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({ appointmentId: p1Appt1, notes: 'Note 1', prescription: 'Rx 1' })
        .expect(201);

      const r2 = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor2Token}`)
        .send({ appointmentId: p1Appt2, notes: 'Note 2', prescription: 'Rx 2' })
        .expect(201);

      const r3 = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({ appointmentId: p1Appt3, notes: 'Note 3', prescription: 'Rx 3' })
        .expect(201);

      await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({ appointmentId: p2Appt, notes: 'Other patient secret', prescription: 'Other Rx' })
        .expect(201);

      const page1Res = await request(app)
        .get('/api/records/my?page=1&limit=2')
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(page1Res.status).toBe(200);
      expect(page1Res.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(page1Res.body.records).toHaveLength(2);
      expect(page1Res.body.records.map((r) => r.id)).toEqual([
        r3.body.record.id,
        r2.body.record.id,
      ]);
      expect(page1Res.body.records[0]).toEqual({
        id: r3.body.record.id,
        appointmentId: p1Appt3,
        notes: 'Note 3',
        prescription: 'Rx 3',
        date: futureDateIst(4),
        timeSlot: '15:00',
        doctorName: TEST_USERS.doctor1.name,
        departmentName: TEST_DEPARTMENT_NAME,
        createdAt: expect.any(String),
      });

      const page2Res = await request(app)
        .get('/api/records/my?page=2&limit=2')
        .set('Authorization', `Bearer ${patient1Token}`);

      expect(page2Res.status).toBe(200);
      expect(page2Res.body.records.map((r) => r.id)).toEqual([r1.body.record.id]);
      expect(JSON.stringify(page1Res.body)).not.toContain('Other patient secret');
      expect(JSON.stringify(page1Res.body)).not.toContain('@');
      expect(JSON.stringify(page1Res.body)).not.toContain('password');
    });
  });

  describe('GET /api/records/:id (FR-18)', () => {
    it('allows owning patient and authoring doctor (200), denies others including ADMIN (403), and returns 404 for missing id', async () => {
      const appointmentId = await createAppointmentInDb({
        patientId: patient1.id,
        doctorId: doctor1.id,
        date: futureDateIst(5),
        timeSlot: '10:30',
        status: 'COMPLETED',
      });

      const created = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId,
          notes: 'Printable notes',
          prescription: 'Printable prescription',
        })
        .expect(201);

      const recordId = created.body.record.id;
      const expectedRecord = {
        id: recordId,
        appointmentId,
        notes: 'Printable notes',
        prescription: 'Printable prescription',
        patientName: TEST_USERS.patient1.name,
        doctorName: TEST_USERS.doctor1.name,
        departmentName: TEST_DEPARTMENT_NAME,
        date: futureDateIst(5),
        timeSlot: '10:30',
        createdAt: expect.any(String),
      };

      const patientOwnerRes = await request(app)
        .get(`/api/records/${recordId}`)
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(patientOwnerRes.status).toBe(200);
      expect(patientOwnerRes.body.record).toEqual(expectedRecord);
      expect(JSON.stringify(patientOwnerRes.body)).not.toContain('@');
      expect(JSON.stringify(patientOwnerRes.body)).not.toContain('password');

      const doctorAuthorRes = await request(app)
        .get(`/api/records/${recordId}`)
        .set('Authorization', `Bearer ${doctor1Token}`);
      expect(doctorAuthorRes.status).toBe(200);
      expect(doctorAuthorRes.body.record).toEqual(expectedRecord);

      for (const forbiddenToken of [patient2Token, doctor2Token, adminToken]) {
        const forbiddenRes = await request(app)
          .get(`/api/records/${recordId}`)
          .set('Authorization', `Bearer ${forbiddenToken}`);

        expect(forbiddenRes.status).toBe(403);
        expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
      }

      const missingRes = await request(app)
        .get('/api/records/999999999')
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('RECORD_NOT_FOUND');

      const badIdRes = await request(app)
        .get('/api/records/not-an-id')
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
