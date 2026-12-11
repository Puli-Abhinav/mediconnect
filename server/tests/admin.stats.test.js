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
const TEST_DEPARTMENTS = ['FR21 Alpha Dept', 'FR21 Zero Dept'];

const TEST_USERS = {
  admin: { name: 'FR21 Admin', email: 'admin@stats.test.local', role: 'ADMIN', isActive: true },
  patient1: { name: 'SECRET_PATIENT_NAME_ONE', email: 'patient1@stats.test.local', role: 'PATIENT', isActive: true },
  patient2: { name: 'SECRET_PATIENT_NAME_TWO', email: 'patient2@stats.test.local', role: 'PATIENT', isActive: true },
  inactivePatient: { name: 'FR21 Inactive Patient', email: 'inactive.pat@stats.test.local', role: 'PATIENT', isActive: false },
  doctor1: { name: 'Dr. FR21 Active', email: 'doctor1@stats.test.local', role: 'DOCTOR', isActive: true },
  inactiveDoctor: { name: 'Dr. FR21 Inactive', email: 'inactive.doc@stats.test.local', role: 'DOCTOR', isActive: false },
};

const ALL_TEST_EMAILS = [
  ...Object.values(TEST_USERS).map((u) => u.email),
  'patient3@stats.test.local',
  'doctor2@stats.test.local',
];

function istDateOffset(daysOffset) {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(daysOffset, 'day').format('YYYY-MM-DD');
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function cleanTestData() {
  await db.query('DELETE FROM audit_logs WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))', [ALL_TEST_EMAILS]);
  await db.query('DELETE FROM users WHERE email = ANY($1)', [ALL_TEST_EMAILS]);
  await db.query(
    `DELETE FROM departments
     WHERE name = ANY($1)
       AND name <> ALL($2)`,
    [TEST_DEPARTMENTS, SEEDED_DEPARTMENTS]
  );
}

describe('FR-21 & FR-22: Admin Stats API (GET /api/admin/stats)', () => {
  let adminUser;
  let patient1;
  let patient2;
  let doctor1;
  let adminToken;
  let patientToken;
  let doctorToken;
  let deptAlphaId;
  let deptZeroId;

  beforeAll(async () => {
    await cleanTestData();

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

    const deptRes = await db.query(
      `INSERT INTO departments (name, description)
       VALUES ($1, 'Active dept'), ($2, 'Empty dept')
       RETURNING id, name`,
      TEST_DEPARTMENTS
    );
    const deptByName = new Map(deptRes.rows.map((d) => [d.name, d.id]));
    deptAlphaId = deptByName.get('FR21 Alpha Dept');
    deptZeroId = deptByName.get('FR21 Zero Dept');

    const specs = Object.values(TEST_USERS);
    const values = [];
    const placeholders = specs.map((u, i) => {
      const base = i * 5;
      values.push(u.name, u.email, passwordHash, u.role, u.isActive);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
    });

    const usersRes = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ${placeholders.join(', ')}
       RETURNING id, name, email, role`,
      values
    );

    const byEmail = new Map(usersRes.rows.map((u) => [u.email, u]));
    adminUser = byEmail.get(TEST_USERS.admin.email);
    patient1 = byEmail.get(TEST_USERS.patient1.email);
    patient2 = byEmail.get(TEST_USERS.patient2.email);
    const docUser1 = byEmail.get(TEST_USERS.doctor1.email);
    const docUserInactive = byEmail.get(TEST_USERS.inactiveDoctor.email);

    const docsRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ($1, $3, 'MD Cardiology', 10), ($2, $4, 'MBBS', 4)
       RETURNING id, user_id`,
      [docUser1.id, docUserInactive.id, deptAlphaId, deptZeroId]
    );
    const docByUserId = new Map(docsRes.rows.map((d) => [d.user_id, d]));
    doctor1 = { ...docByUserId.get(docUser1.id), user: docUser1 };

    adminToken = signToken(adminUser);
    patientToken = signToken(patient1);
    doctorToken = signToken(docUser1);
  });

  beforeEach(async () => {
    await db.query(
      `DELETE FROM appointments
       WHERE patient_id = ANY($1)
          OR doctor_id = $2`,
      [[patient1.id, patient2.id], doctor1.id]
    );
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  it('returns 200 with documented stats shape for ADMIN', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totals: {
        patients: expect.any(Number),
        doctors: expect.any(Number),
      },
      appointmentsByStatus: {
        BOOKED: expect.any(Number),
        COMPLETED: expect.any(Number),
        CANCELLED: expect.any(Number),
      },
      appointmentsByDepartment: expect.any(Array),
      appointmentsLast7Days: expect.any(Array),
    });
    expect(res.body.appointmentsLast7Days).toHaveLength(7);
  });

  it('rejects PATIENT and DOCTOR with 403 and unauthenticated requests with 401', async () => {
    const unauthRes = await request(app).get('/api/admin/stats');
    expect(unauthRes.status).toBe(401);

    const patientRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(patientRes.status).toBe(403);
    expect(patientRes.body.error.code).toBe('FORBIDDEN');

    const doctorRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(doctorRes.status).toBe(403);
    expect(doctorRes.body.error.code).toBe('FORBIDDEN');
  });

  it('matches active patient/doctor totals, status counts, department breakdown including 0, and last 7 days IST window without leaking private data', async () => {
    const baselineRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const todayIst = istDateOffset(0);
    const sixDaysAgoIst = istDateOffset(-6);
    const sevenDaysAgoIst = istDateOffset(-7);
    const secretReason = 'SECRET_APPT_REASON_MIGRAINE';
    const secretNotes = 'SECRET_MEDICAL_NOTES_99';
    const secretRx = 'SECRET_PRESCRIPTION_99';

    // Insert 4 appointments:
    // - 2 BOOKED (today + 6 days ago)
    // - 1 COMPLETED (7 days ago, outside 7-day window, with medical record)
    // - 1 CANCELLED (today)
    const apptRes = await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, reason, status)
       VALUES
         ($1, $3, $4::date, '10:00', $7, 'BOOKED'),
         ($2, $3, $5::date, '10:30', $7, 'BOOKED'),
         ($1, $3, $6::date, '11:00', $7, 'COMPLETED'),
         ($2, $3, $4::date, '11:30', $7, 'CANCELLED')
       RETURNING id, status`,
      [patient1.id, patient2.id, doctor1.id, todayIst, sixDaysAgoIst, sevenDaysAgoIst, secretReason]
    );

    const completedAppt = apptRes.rows.find((r) => r.status === 'COMPLETED');
    await db.query(
      `INSERT INTO medical_records (appointment_id, notes, prescription)
       VALUES ($1, $2, $3)`,
      [completedAppt.id, secretNotes, secretRx]
    );

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
    const extraUsersRes = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES
         ('FR21 Extra Patient', 'patient3@stats.test.local', $1, 'PATIENT', TRUE),
         ('Dr. FR21 Extra', 'doctor2@stats.test.local', $1, 'DOCTOR', TRUE)
       RETURNING id, role`,
      [passwordHash]
    );
    const extraDoctorUser = extraUsersRes.rows.find((u) => u.role === 'DOCTOR');
    await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ($1, $2, 'MD Extra', 3)`,
      [extraDoctorUser.id, deptAlphaId]
    );

    const afterRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Active totals increment by +1 patient and +1 doctor (inactivePatient & inactiveDoctor remain excluded).
    expect(afterRes.body.totals).toEqual({
      patients: baselineRes.body.totals.patients + 1,
      doctors: baselineRes.body.totals.doctors + 1,
    });
    expect(afterRes.body.totals.patients).toBeGreaterThanOrEqual(3);
    expect(afterRes.body.totals.doctors).toBeGreaterThanOrEqual(2);

    // Status counts reflect the 4 inserted appointments.
    expect(afterRes.body.appointmentsByStatus).toEqual({
      BOOKED: baselineRes.body.appointmentsByStatus.BOOKED + 2,
      COMPLETED: baselineRes.body.appointmentsByStatus.COMPLETED + 1,
      CANCELLED: baselineRes.body.appointmentsByStatus.CANCELLED + 1,
    });

    // Every department appears, including FR21 Zero Dept with count 0.
    const alphaDept = afterRes.body.appointmentsByDepartment.find(
      (d) => d.departmentId === deptAlphaId
    );
    const zeroDept = afterRes.body.appointmentsByDepartment.find(
      (d) => d.departmentId === deptZeroId
    );
    expect(alphaDept).toEqual({
      departmentId: deptAlphaId,
      departmentName: 'FR21 Alpha Dept',
      count: 4,
    });
    expect(zeroDept).toEqual({
      departmentId: deptZeroId,
      departmentName: 'FR21 Zero Dept',
      count: 0,
    });

    // Last 7 days: 7 entries oldest first, ending with today in IST.
    const days = afterRes.body.appointmentsLast7Days;
    expect(days).toHaveLength(7);
    expect(days[0].date).toBe(sixDaysAgoIst);
    expect(days[6].date).toBe(todayIst);

    const baselineByDate = new Map(
      baselineRes.body.appointmentsLast7Days.map((d) => [d.date, d.count])
    );
    expect(days[0].count).toBe((baselineByDate.get(sixDaysAgoIst) || 0) + 1); // 6 days ago counted
    expect(days[6].count).toBe((baselineByDate.get(todayIst) || 0) + 2); // today counted (BOOKED + CANCELLED)
    // 7 days ago appointment must not appear in the 7-day window:
    const totalDeltaIn7Days = days.reduce(
      (sum, d) => sum + (d.count - (baselineByDate.get(d.date) || 0)),
      0
    );
    expect(totalDeltaIn7Days).toBe(3);

    // No patient names, reasons, notes, or prescriptions anywhere in response.
    const serialized = JSON.stringify(afterRes.body);
    expect(serialized).not.toContain(TEST_USERS.patient1.name);
    expect(serialized).not.toContain(TEST_USERS.patient2.name);
    expect(serialized).not.toContain(secretReason);
    expect(serialized).not.toContain(secretNotes);
    expect(serialized).not.toContain(secretRx);
  });
});
