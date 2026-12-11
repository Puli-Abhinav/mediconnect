const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const app = require('../app');
const db = require('../db');
const auditDb = require('../db/audit');
const { HOSPITAL_TIMEZONE } = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const TEST_PASSWORD = 'Password123!';
const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];
const TEST_DEPARTMENT_NAME = 'FR23_24 Audit Test Dept';

const TEST_USERS = {
  admin: { name: 'FR23 Admin', email: 'admin@audit.test.local', role: 'ADMIN' },
  patient1: { name: 'FR23 Patient One', email: 'patient1@audit.test.local', role: 'PATIENT' },
  patient2: { name: 'FR23 Patient Two', email: 'patient2@audit.test.local', role: 'PATIENT' },
  doctor1: { name: 'Dr. FR23 One', email: 'doctor1@audit.test.local', role: 'DOCTOR' },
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
  await db.query(
    'DELETE FROM audit_logs WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))',
    [ALL_TEST_EMAILS]
  );
  await db.query('DELETE FROM users WHERE email = ANY($1)', [ALL_TEST_EMAILS]);
  await db.query(
    `DELETE FROM departments
     WHERE name = $1
       AND name <> ALL($2)`,
    [TEST_DEPARTMENT_NAME, SEEDED_DEPARTMENTS]
  );
}

describe('FR-23 & FR-24: Audit Logging & Admin Audit Logs API', () => {
  let adminUser;
  let patient1;
  let patient2;
  let doctor1;
  let adminToken;
  let patient1Token;
  let patient2Token;
  let doctor1Token;
  let departmentId;

  beforeAll(async () => {
    await cleanTestData();

    const [passwordHash, deptRes] = await Promise.all([
      bcrypt.hash(TEST_PASSWORD, 10),
      db.query(
        `INSERT INTO departments (name, description)
         VALUES ($1, 'Test department for audit tests')
         RETURNING id`,
        [TEST_DEPARTMENT_NAME]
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
    adminUser = byEmail.get(TEST_USERS.admin.email);
    patient1 = byEmail.get(TEST_USERS.patient1.email);
    patient2 = byEmail.get(TEST_USERS.patient2.email);
    const docUser1 = byEmail.get(TEST_USERS.doctor1.email);

    const docRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ($1, $2, 'MD Cardiology', 10)
       RETURNING id, user_id`,
      [docUser1.id, departmentId]
    );
    doctor1 = { ...docRes.rows[0], user: docUser1 };

    adminToken = signToken(adminUser);
    patient1Token = signToken(patient1);
    patient2Token = signToken(patient2);
    doctor1Token = signToken(docUser1);
  });

  beforeEach(async () => {
    const testUserIds = [adminUser.id, patient1.id, patient2.id, doctor1.user.id];
    await db.query('DELETE FROM audit_logs WHERE user_id = ANY($1)', [testUserIds]);
    await db.query('DELETE FROM notifications WHERE user_id = ANY($1)', [testUserIds]);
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

  it('writes RECORD_CREATED, RECORD_VIEWED, APPOINTMENT_CANCELLED, and ACCESS_DENIED audit entries without leaking clinical text', async () => {
    const secretNotes = 'AUDIT_SECRET_NOTES_ALPHA';
    const secretRx = 'AUDIT_SECRET_RX_BETA';

    // 1. Complete an appointment and create a medical record -> RECORD_CREATED / SUCCESS
    const completedApptRes = await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
       VALUES ($1, $2, $3::date, '10:00', 'COMPLETED')
       RETURNING id`,
      [patient1.id, doctor1.id, futureDateIst(3)]
    );
    const completedApptId = completedApptRes.rows[0].id;

    const recordRes = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${doctor1Token}`)
      .send({
        appointmentId: completedApptId,
        notes: secretNotes,
        prescription: secretRx,
      })
      .expect(201);
    const recordId = recordRes.body.record.id;

    // 2. Owning patient views record -> RECORD_VIEWED / SUCCESS with viewer user id
    await request(app)
      .get(`/api/records/${recordId}`)
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(200);

    // 3. Patient cancels own future appointment -> APPOINTMENT_CANCELLED / SUCCESS
    const bookedApptRes = await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
       VALUES ($1, $2, $3::date, '11:00', 'BOOKED')
       RETURNING id`,
      [patient1.id, doctor1.id, futureDateIst(4)]
    );
    const bookedApptId = bookedApptRes.rows[0].id;

    await request(app)
      .patch(`/api/appointments/${bookedApptId}/cancel`)
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(200);

    // 4. Another patient tries viewing the record (403) -> ACCESS_DENIED / DENIED
    await request(app)
      .get(`/api/records/${recordId}`)
      .set('Authorization', `Bearer ${patient2Token}`)
      .expect(403);

    // 5. Patient calls admin route (403) -> ACCESS_DENIED / DENIED
    await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(403);

    const logsRes = await db.query(
      `SELECT user_id, action, resource_type, resource_id, outcome
       FROM audit_logs
       WHERE user_id = ANY($1)
       ORDER BY id ASC`,
      [[adminUser.id, patient1.id, patient2.id, doctor1.user.id]]
    );

    expect(logsRes.rows).toEqual([
      {
        user_id: doctor1.user.id,
        action: 'RECORD_CREATED',
        resource_type: 'MEDICAL_RECORD',
        resource_id: String(recordId),
        outcome: 'SUCCESS',
      },
      {
        user_id: patient1.id,
        action: 'RECORD_VIEWED',
        resource_type: 'MEDICAL_RECORD',
        resource_id: String(recordId),
        outcome: 'SUCCESS',
      },
      {
        user_id: patient1.id,
        action: 'APPOINTMENT_CANCELLED',
        resource_type: 'APPOINTMENT',
        resource_id: String(bookedApptId),
        outcome: 'SUCCESS',
      },
      {
        user_id: patient2.id,
        action: 'ACCESS_DENIED',
        resource_type: 'MEDICAL_RECORD',
        resource_id: String(recordId),
        outcome: 'DENIED',
      },
      {
        user_id: patient1.id,
        action: 'ACCESS_DENIED',
        resource_type: 'ROUTE',
        resource_id: '/api/admin/stats',
        outcome: 'DENIED',
      },
    ]);

    const serialized = JSON.stringify(logsRes.rows);
    expect(serialized).not.toContain(secretNotes);
    expect(serialized).not.toContain(secretRx);
  });

  it('writes no audit entry for unauthenticated 401 requests', async () => {
    const beforeCountRes = await db.query('SELECT COUNT(*)::int AS count FROM audit_logs');

    await request(app).get('/api/admin/stats').expect(401);
    await request(app).get('/api/admin/audit-logs').expect(401);
    await request(app).get('/api/records/1').expect(401);

    const afterCountRes = await db.query('SELECT COUNT(*)::int AS count FROM audit_logs');
    expect(afterCountRes.rows[0].count).toBe(beforeCountRes.rows[0].count);
  });

  it('still completes the main request with original status if audit writing throws', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const auditSpy = jest
      .spyOn(auditDb, 'createAuditEntry')
      .mockRejectedValue(new Error('Simulated audit DB outage'));

    try {
      const apptRes = await db.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
         VALUES ($1, $2, $3::date, '14:00', 'COMPLETED')
         RETURNING id`,
        [patient1.id, doctor1.id, futureDateIst(5)]
      );

      const createRecRes = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctor1Token}`)
        .send({
          appointmentId: apptRes.rows[0].id,
          notes: 'Resilience notes',
          prescription: 'Resilience rx',
        });

      expect(createRecRes.status).toBe(201);

      const forbiddenRes = await request(app)
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${patient1Token}`);
      expect(forbiddenRes.status).toBe(403);

      expect(auditSpy).toHaveBeenCalledTimes(2);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Audit log creation failed for action:',
        'RECORD_CREATED'
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        'Audit log creation failed for action:',
        'ACCESS_DENIED'
      );
    } finally {
      auditSpy.mockRestore();
      consoleSpy.mockRestore();
    }
  });

  describe('GET /api/admin/audit-logs (FR-24)', () => {
    it('returns entries newest first with pagination and user name/role, supports action/outcome filters, and rejects invalid filters and non-admins', async () => {
      const e1 = await auditDb.createAuditEntry({
        userId: doctor1.user.id,
        action: 'RECORD_CREATED',
        resourceType: 'MEDICAL_RECORD',
        resourceId: 101,
        outcome: 'SUCCESS',
      });
      const e2 = await auditDb.createAuditEntry({
        userId: patient1.id,
        action: 'RECORD_VIEWED',
        resourceType: 'MEDICAL_RECORD',
        resourceId: 101,
        outcome: 'SUCCESS',
      });
      const e3 = await auditDb.createAuditEntry({
        userId: patient2.id,
        action: 'ACCESS_DENIED',
        resourceType: 'MEDICAL_RECORD',
        resourceId: 101,
        outcome: 'DENIED',
      });

      // Patient gets 403 (which also logs an ACCESS_DENIED entry).
      await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${patient1Token}`)
        .expect(403);

      // Admin views page 1 with limit 2 -> newest first, does not audit viewing.
      const page1Res = await request(app)
        .get('/api/admin/audit-logs?page=1&limit=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(page1Res.status).toBe(200);
      expect(page1Res.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      });
      expect(page1Res.body.auditLogs).toHaveLength(2);
      // Most recent entry is the 403 ACCESS_DENIED from patient1 calling /api/admin/audit-logs,
      // followed by e3.
      expect(page1Res.body.auditLogs[0]).toMatchObject({
        action: 'ACCESS_DENIED',
        outcome: 'DENIED',
        user: {
          id: patient1.id,
          name: TEST_USERS.patient1.name,
          role: 'PATIENT',
        },
      });
      expect(page1Res.body.auditLogs[1]).toMatchObject({
        id: e3.id,
        action: 'ACCESS_DENIED',
        resourceType: 'MEDICAL_RECORD',
        resourceId: '101',
        outcome: 'DENIED',
        createdAt: expect.any(String),
        user: {
          id: patient2.id,
          name: TEST_USERS.patient2.name,
          role: 'PATIENT',
        },
      });

      // Filter by action=RECORD_CREATED&outcome=SUCCESS
      const filteredRes = await request(app)
        .get('/api/admin/audit-logs?action=RECORD_CREATED&outcome=SUCCESS')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(filteredRes.status).toBe(200);
      expect(filteredRes.body.auditLogs.some((l) => l.id === e1.id)).toBe(true);
      expect(
        filteredRes.body.auditLogs.every(
          (l) => l.action === 'RECORD_CREATED' && l.outcome === 'SUCCESS'
        )
      ).toBe(true);

      // Filter by action=RECORD_VIEWED
      const viewedRes = await request(app)
        .get('/api/admin/audit-logs?action=RECORD_VIEWED')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(viewedRes.status).toBe(200);
      expect(viewedRes.body.auditLogs.some((l) => l.id === e2.id)).toBe(true);

      // Invalid action / outcome filters -> 400 VALIDATION_ERROR
      const badActionRes = await request(app)
        .get('/api/admin/audit-logs?action=UNKNOWN_ACTION')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(badActionRes.status).toBe(400);
      expect(badActionRes.body.error.code).toBe('VALIDATION_ERROR');

      const badOutcomeRes = await request(app)
        .get('/api/admin/audit-logs?outcome=MAYBE')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(badOutcomeRes.status).toBe(400);
      expect(badOutcomeRes.body.error.code).toBe('VALIDATION_ERROR');

      // Confirm viewing audit logs did not create any audit entry for adminUser.
      const adminAuditRes = await db.query(
        'SELECT COUNT(*)::int AS count FROM audit_logs WHERE user_id = $1',
        [adminUser.id]
      );
      expect(adminAuditRes.rows[0].count).toBe(0);
    });
  });
});
