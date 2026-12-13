const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const app = require('../app');
const { buildCorsOptions, validateProductionConfig } = require('../app');
const db = require('../db');
const { resetAuthRateLimiters } = require('../middleware/rateLimit');
const { HOSPITAL_TIMEZONE } = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const TEST_PASSWORD = 'Password123!';
const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];
const TEST_DEPT_PREFIX = 'SecAudit Dept ';
const TEST_EMAIL_DOMAIN = '@secaudit.test.local';

const TRACKED_EMAILS = [
  `admin${TEST_EMAIL_DOMAIN}`,
  `patient.a${TEST_EMAIL_DOMAIN}`,
  `patient.b${TEST_EMAIL_DOMAIN}`,
  `doctor.a${TEST_EMAIL_DOMAIN}`,
  `doctor.b${TEST_EMAIL_DOMAIN}`,
  `escalate${TEST_EMAIL_DOMAIN}`,
  `ratelimit${TEST_EMAIL_DOMAIN}`,
];

function futureDateIst(daysAhead) {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(daysAhead, 'day').format('YYYY-MM-DD');
}

function todayDateIst() {
  return dayjs().tz(HOSPITAL_TIMEZONE).format('YYYY-MM-DD');
}

function pastDateIst(daysAgo) {
  return dayjs().tz(HOSPITAL_TIMEZONE).subtract(daysAgo, 'day').format('YYYY-MM-DD');
}

async function cleanTestData() {
  await db.query(
    `DELETE FROM audit_logs
     WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1) OR email LIKE $2)`,
    [TRACKED_EMAILS, `%${TEST_EMAIL_DOMAIN}`]
  );
  await db.query(
    `DELETE FROM users
     WHERE email = ANY($1) OR email LIKE $2`,
    [TRACKED_EMAILS, `%${TEST_EMAIL_DOMAIN}`]
  );
  await db.query(
    `DELETE FROM departments
     WHERE name LIKE $1
       AND name <> ALL($2)`,
    [`${TEST_DEPT_PREFIX}%`, SEEDED_DEPARTMENTS]
  );
}

async function insertUser({ name, email, role, isActive = true }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const res = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, is_active`,
    [name, email, passwordHash, role, isActive]
  );
  return res.rows[0];
}

describe('Security Hardening & End-to-End Functional Verification (FR-1 to FR-24)', () => {
  beforeAll(async () => {
    resetAuthRateLimiters();
    await cleanTestData();
  });

  afterEach(() => {
    resetAuthRateLimiters();
  });

  afterAll(async () => {
    resetAuthRateLimiters();
    await cleanTestData();
    await db.pool.end();
  });

  describe('HTTP Hardening, CORS, Production Config & Rate Limiting', () => {
    it('sets security headers, disables X-Powered-By, and returns JSON 404 for unknown routes', async () => {
      const healthRes = await request(app).get('/api/health');

      expect(healthRes.status).toBe(200);
      expect(healthRes.headers['x-powered-by']).toBeUndefined();
      expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
      expect(healthRes.headers['x-frame-options']).toBe('DENY');
      expect(healthRes.headers['referrer-policy']).toBe('no-referrer');
      expect(healthRes.headers['x-dns-prefetch-control']).toBe('off');
      expect(healthRes.headers['x-download-options']).toBe('noopen');
      expect(healthRes.headers['x-permitted-cross-domain-policies']).toBe('none');
      expect(healthRes.headers['content-security-policy']).toContain("default-src 'none'");

      const notFoundRes = await request(app).get('/api/nonexistent-endpoint');
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'Route not found',
        },
      });
    });

    it('enforces strict CLIENT_ORIGIN CORS allowlist and rejects wildcard or unlisted origins', async () => {
      const origEnv = process.env.NODE_ENV;
      const origClientOrigin = process.env.CLIENT_ORIGIN;

      try {
        process.env.NODE_ENV = 'production';
        process.env.CLIENT_ORIGIN = 'https://mediconnect.vercel.app/, *';
        const prodCors = buildCorsOptions();

        await new Promise((resolve, reject) => {
          prodCors.origin('https://mediconnect.vercel.app', (err, allowed) => {
            if (err) return reject(err);
            expect(allowed).toBe(true);
            return resolve();
          });
        });

        await new Promise((resolve, reject) => {
          prodCors.origin('https://evil.example.com', (err, allowed) => {
            if (err) return reject(err);
            expect(allowed).toBe(false);
            return resolve();
          });
        });

        delete process.env.CLIENT_ORIGIN;
        const missingOriginCors = buildCorsOptions();
        await new Promise((resolve, reject) => {
          missingOriginCors.origin('http://localhost:5173', (err, allowed) => {
            if (err) return reject(err);
            expect(allowed).toBe(false);
            return resolve();
          });
        });

        const blockedRes = await request(app)
          .get('/api/health')
          .set('Origin', 'https://untrusted-site.example');
        expect(blockedRes.status).toBe(200);
        expect(blockedRes.headers['access-control-allow-origin']).toBeUndefined();
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origClientOrigin === undefined) {
          delete process.env.CLIENT_ORIGIN;
        } else {
          process.env.CLIENT_ORIGIN = origClientOrigin;
        }
      }
    });

    it('fails fast in production when JWT_SECRET is missing', () => {
      const origEnv = process.env.NODE_ENV;
      const origSecret = process.env.JWT_SECRET;

      try {
        process.env.NODE_ENV = 'production';
        delete process.env.JWT_SECRET;
        expect(() => validateProductionConfig()).toThrow(
          'JWT_SECRET environment variable is required in production'
        );
      } finally {
        process.env.NODE_ENV = origEnv;
        process.env.JWT_SECRET = origSecret;
      }
    });

    it('rejects forged alg:none JWTs and invalid PG integer IDs with 401/400 instead of 500', async () => {
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: 1, id: 1, role: 'ADMIN' })).toString('base64url');
      const noneToken = `${header}.${payload}.`;

      const noneRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${noneToken}`);
      expect(noneRes.status).toBe(401);
      expect(noneRes.body.error.code).toBe('INVALID_TOKEN');

      const admin = await insertUser({
        name: 'Overflow Admin',
        email: `admin${TEST_EMAIL_DOMAIN}`,
        role: 'ADMIN',
      });
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD })
        .expect(200);
      const adminToken = loginRes.body.token;

      const deptOverflow = await request(app)
        .patch('/api/departments/999999999999')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: `${TEST_DEPT_PREFIX}Overflow` });
      expect(deptOverflow.status).toBe(400);
      expect(deptOverflow.body.error.code).toBe('VALIDATION_ERROR');

      const docOverflow = await request(app)
        .post('/api/doctors')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Dr. Overflow',
          email: `overflow.doc${TEST_EMAIL_DOMAIN}`,
          password: TEST_PASSWORD,
          departmentId: 999999999999,
          qualification: 'MD',
        });
      expect(docOverflow.status).toBe(400);
      expect(docOverflow.body.error.code).toBe('VALIDATION_ERROR');

      const slotOverflow = await request(app)
        .get(`/api/doctors/999999999999/slots?date=${futureDateIst(2)}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(slotOverflow.status).toBe(400);
      expect(slotOverflow.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rate limits excessive requests to /api/auth/login and /api/auth/register with 429', async () => {
      for (let i = 0; i < 20; i += 1) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: `nobody${i}${TEST_EMAIL_DOMAIN}`, password: 'WrongPassword1!' });
        expect(res.status).toBe(401);
      }

      const loginBlocked = await request(app)
        .post('/api/auth/login')
        .send({ email: `nobody21${TEST_EMAIL_DOMAIN}`, password: 'WrongPassword1!' });
      expect(loginBlocked.status).toBe(429);
      expect(loginBlocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(loginBlocked.headers['retry-after']).toBeDefined();

      for (let i = 0; i < 20; i += 1) {
        const res = await request(app)
          .post('/api/auth/register')
          .send({ name: 'Bad', email: 'not-an-email', password: '123' });
        expect(res.status).toBe(400);
      }

      const registerBlocked = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Rate Limited', email: `ratelimit${TEST_EMAIL_DOMAIN}`, password: TEST_PASSWORD });
      expect(registerBlocked.status).toBe(429);
      expect(registerBlocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Full End-to-End Lifecycle & Security Verification (FR-1 to FR-24)', () => {
    it('verifies FR-1 through FR-24 end-to-end with IDOR, RBAC, IST cutoffs, notifications, stats, and audit logs', async () => {
      await cleanTestData();

      // Seed an Admin in DB (FR-3)
      const adminUser = await insertUser({
        name: 'SecAudit Admin',
        email: `admin${TEST_EMAIL_DOMAIN}`,
        role: 'ADMIN',
      });

      // FR-1 & Mass Assignment protection: Register Patient A and Patient B, rejecting role escalation & isActive tampering
      const regARes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Patient Alpha',
          email: `patient.a${TEST_EMAIL_DOMAIN}`,
          password: TEST_PASSWORD,
          role: 'ADMIN',
          isActive: false,
        });
      expect(regARes.status).toBe(201);
      expect(regARes.body.user.role).toBe('PATIENT');
      expect(regARes.body.user).not.toHaveProperty('password_hash');

      const regBRes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Patient Beta',
          email: `patient.b${TEST_EMAIL_DOMAIN}`,
          password: TEST_PASSWORD,
        });
      expect(regBRes.status).toBe(201);
      const patientAId = regARes.body.user.id;
      const patientBId = regBRes.body.user.id;

      // FR-2: Valid & invalid logins + FR-4: unauthenticated 401
      await request(app).get('/api/auth/me').expect(401);
      await request(app)
        .post('/api/auth/login')
        .send({ email: `patient.a${TEST_EMAIL_DOMAIN}`, password: 'WrongPassword!' })
        .expect(401);

      const [adminLogin, pALogin, pBLogin] = await Promise.all([
        request(app).post('/api/auth/login').send({ email: adminUser.email, password: TEST_PASSWORD }).expect(200),
        request(app).post('/api/auth/login').send({ email: `patient.a${TEST_EMAIL_DOMAIN}`, password: TEST_PASSWORD }).expect(200),
        request(app).post('/api/auth/login').send({ email: `patient.b${TEST_EMAIL_DOMAIN}`, password: TEST_PASSWORD }).expect(200),
      ]);

      const adminToken = adminLogin.body.token;
      const patientAToken = pALogin.body.token;
      const patientBToken = pBLogin.body.token;

      // FR-4: Cross-role access denied -> 403 + DENIED audit log entry
      const crossRoleRes = await request(app)
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${patientAToken}`);
      expect(crossRoleRes.status).toBe(403);
      expect(crossRoleRes.body.error.code).toBe('FORBIDDEN');

      // FR-6: Admin create/edit department, reject duplicate (409)
      const deptName = `${TEST_DEPT_PREFIX}Neurology`;
      const deptUpdatedName = `${TEST_DEPT_PREFIX}Neurosciences`;
      const createDeptRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: deptName, description: 'Brain care' })
        .expect(201);
      const deptId = createDeptRes.body.department.id;

      await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: deptName.toLowerCase() })
        .expect(409);

      const editDeptRes = await request(app)
        .patch(`/api/departments/${deptId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: deptUpdatedName, description: 'Updated brain & nerve care' })
        .expect(200);
      expect(editDeptRes.body.department.name).toBe(deptUpdatedName);

      // FR-7: Admin create Doctor A and Doctor B
      const docARes = await request(app)
        .post('/api/doctors')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Dr. SecAudit Alpha',
          email: `doctor.a${TEST_EMAIL_DOMAIN}`,
          password: TEST_PASSWORD,
          departmentId: deptId,
          qualification: 'MD, DM Neurology',
          experienceYears: 10,
        })
        .expect(201);
      expect(docARes.body.doctor).not.toHaveProperty('password_hash');

      const docBRes = await request(app)
        .post('/api/doctors')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Dr. SecAudit Beta',
          email: `doctor.b${TEST_EMAIL_DOMAIN}`,
          password: TEST_PASSWORD,
          departmentId: deptId,
          qualification: 'MBBS, DNB',
          experienceYears: 6,
        })
        .expect(201);

      const doctorA = docARes.body.doctor;
      const doctorB = docBRes.body.doctor;

      const [docALogin, docBLogin] = await Promise.all([
        request(app).post('/api/auth/login').send({ email: doctorA.email, password: TEST_PASSWORD }).expect(200),
        request(app).post('/api/auth/login').send({ email: doctorB.email, password: TEST_PASSWORD }).expect(200),
      ]);
      const doctorAToken = docALogin.body.token;
      const doctorBToken = docBLogin.body.token;

      // FR-8: Search, filter, paginate doctors
      const docSearchRes = await request(app)
        .get('/api/doctors')
        .query({ search: 'SecAudit', departmentId: deptId, page: 1, limit: 1 })
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(200);
      expect(docSearchRes.body.doctors).toHaveLength(1);
      expect(docSearchRes.body.pagination.total).toBe(2);
      expect(docSearchRes.body.pagination.totalPages).toBe(2);
      expect(JSON.stringify(docSearchRes.body)).not.toContain('password_hash');

      // FR-9 & FR-10: Fetch IST slots (10:00-16:30)
      const targetDate = futureDateIst(4);
      const slotsRes = await request(app)
        .get(`/api/doctors/${doctorA.id}/slots?date=${targetDate}`)
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(200);
      expect(slotsRes.body.slots).toHaveLength(14);
      expect(slotsRes.body.slots[0].time).toBe('10:00');
      expect(slotsRes.body.slots[13].time).toBe('16:30');

      // FR-11: Reject past and same-day booking (400)
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patientAToken}`)
        .send({ doctorId: doctorA.id, date: todayDateIst(), timeSlot: '10:00' })
        .expect(400);
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patientAToken}`)
        .send({ doctorId: doctorA.id, date: pastDateIst(1), timeSlot: '10:00' })
        .expect(400);

      // FR-11 & FR-12: Book valid future slot (201) and reject double-booking (409 SLOT_ALREADY_BOOKED)
      const bookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patientAToken}`)
        .send({
          doctorId: doctorA.id,
          date: targetDate,
          timeSlot: '11:00',
          reason: 'Migraine follow-up',
        })
        .expect(201);
      const apptId = bookRes.body.appointment.id;

      const doubleBookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patientBToken}`)
        .send({
          doctorId: doctorA.id,
          date: targetDate,
          timeSlot: '11:00',
        });
      expect(doubleBookRes.status).toBe(409);
      expect(doubleBookRes.body.error.code).toBe('SLOT_ALREADY_BOOKED');

      // FR-13 IDOR: Patient B cannot cancel Patient A's appointment (403)
      await request(app)
        .patch(`/api/appointments/${apptId}/cancel`)
        .set('Authorization', `Bearer ${patientBToken}`)
        .expect(403);

      // FR-13: 2-hour IST cancellation cutoff (400)
      const cutoffDate = futureDateIst(2);
      const cutoffInsert = await db.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, status)
         VALUES ($1, $2, $3::date, '15:00', 'BOOKED')
         RETURNING id`,
        [patientAId, doctorA.id, cutoffDate]
      );
      const cutoffApptId = cutoffInsert.rows[0].id;

      jest.useFakeTimers({
        doNotFake: [
          'nextTick', 'setImmediate', 'setTimeout', 'clearTimeout',
          'setInterval', 'clearInterval', 'hrtime', 'performance', 'queueMicrotask',
        ],
      });
      try {
        jest.setSystemTime(new Date(`${cutoffDate}T13:30:00+05:30`));
        const freshPatientAToken = jwt.sign(
          { sub: patientAId, id: patientAId, role: 'PATIENT' },
          process.env.JWT_SECRET,
          { expiresIn: '1h' }
        );
        const cutoffRes = await request(app)
          .patch(`/api/appointments/${cutoffApptId}/cancel`)
          .set('Authorization', `Bearer ${freshPatientAToken}`);
        expect(cutoffRes.status).toBe(400);
        expect(cutoffRes.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');
      } finally {
        jest.useRealTimers();
      }

      // FR-14 & FR-16: Cannot add record to uncompleted appointment (400)
      await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctorAToken}`)
        .send({
          appointmentId: apptId,
          notes: 'Premature notes',
          prescription: 'Premature Rx',
        })
        .expect(400);

      // FR-14: Doctor B cannot complete Doctor A's appointment (403)
      await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${doctorBToken}`)
        .expect(403);

      // FR-14: Owning Doctor A marks BOOKED appointment COMPLETED (200)
      const completeRes = await request(app)
        .patch(`/api/appointments/${apptId}/complete`)
        .set('Authorization', `Bearer ${doctorAToken}`)
        .expect(200);
      expect(completeRes.body.appointment.status).toBe('COMPLETED');

      // FR-16: Doctor B cannot add record to Doctor A's appointment (403)
      await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctorBToken}`)
        .send({
          appointmentId: apptId,
          notes: 'Cross-doctor notes',
          prescription: 'Cross-doctor Rx',
        })
        .expect(403);

      // FR-16: Owning Doctor A creates record (201); duplicate rejected (409)
      const createRecRes = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctorAToken}`)
        .send({
          appointmentId: apptId,
          notes: 'Tension headache, vitals normal.',
          prescription: 'Tab Paracetamol 500mg SOS.',
        })
        .expect(201);
      const recordId = createRecRes.body.record.id;

      await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${doctorAToken}`)
        .send({
          appointmentId: apptId,
          notes: 'Duplicate notes',
          prescription: 'Duplicate Rx',
        })
        .expect(409);

      // FR-17 & FR-18: Patient A and authoring Doctor A can GET /api/records/:id (200);
      // Patient B, Doctor B, and Admin receive 403
      const pAMyRecords = await request(app)
        .get('/api/records/my')
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(200);
      expect(pAMyRecords.body.records.some((r) => r.id === recordId)).toBe(true);

      await request(app)
        .get(`/api/records/${recordId}`)
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(200);
      await request(app)
        .get(`/api/records/${recordId}`)
        .set('Authorization', `Bearer ${doctorAToken}`)
        .expect(200);

      for (const unauthorizedToken of [patientBToken, doctorBToken, adminToken]) {
        await request(app)
          .get(`/api/records/${recordId}`)
          .set('Authorization', `Bearer ${unauthorizedToken}`)
          .expect(403);
      }

      // FR-19 & FR-20: Notifications generated on booking, completion, and record creation;
      // User B cannot mark User A's notification read (403)
      const pANotifsRes = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(200);
      const notifTypes = new Set(pANotifsRes.body.notifications.map((n) => n.type));
      expect(notifTypes.has('APPOINTMENT_BOOKED')).toBe(true);
      expect(notifTypes.has('APPOINTMENT_COMPLETED')).toBe(true);
      expect(notifTypes.has('RECORD_ADDED')).toBe(true);

      const pANotifId = pANotifsRes.body.notifications[0].id;
      await request(app)
        .patch(`/api/notifications/${pANotifId}/read`)
        .set('Authorization', `Bearer ${patientBToken}`)
        .expect(403);

      await request(app)
        .patch(`/api/notifications/${pANotifId}/read`)
        .set('Authorization', `Bearer ${patientAToken}`)
        .expect(204);

      // FR-21 & FR-22: Admin stats totals and chart arrays
      const statsRes = await request(app)
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(statsRes.body.totals.patients).toBeGreaterThanOrEqual(2);
      expect(statsRes.body.totals.doctors).toBeGreaterThanOrEqual(2);
      expect(statsRes.body.appointmentsByStatus.COMPLETED).toBeGreaterThanOrEqual(1);
      expect(statsRes.body.appointmentsByDepartment.some((d) => d.departmentId === deptId)).toBe(true);
      expect(statsRes.body.appointmentsLast7Days).toHaveLength(7);

      // FR-24: Admin audit logs capture both SUCCESS and DENIED events
      const [successLogsRes, deniedLogsRes] = await Promise.all([
        request(app)
          .get('/api/admin/audit-logs?outcome=SUCCESS&limit=50')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200),
        request(app)
          .get('/api/admin/audit-logs?outcome=DENIED&limit=50')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200),
      ]);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'DEPARTMENT_CREATED' && l.resourceId === String(deptId)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'DEPARTMENT_UPDATED' && l.resourceId === String(deptId)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'DOCTOR_CREATED' && l.resourceId === String(doctorA.id)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'APPOINTMENT_BOOKED' && l.resourceId === String(apptId)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'APPOINTMENT_COMPLETED' && l.resourceId === String(apptId)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'RECORD_CREATED' && l.resourceId === String(recordId)
        )
      ).toBe(true);
      expect(
        successLogsRes.body.auditLogs.some(
          (l) => l.action === 'RECORD_VIEWED' && l.resourceId === String(recordId)
        )
      ).toBe(true);
      expect(
        deniedLogsRes.body.auditLogs.some(
          (l) => l.action === 'ACCESS_DENIED' && l.outcome === 'DENIED'
        )
      ).toBe(true);

      // FR-5: Deactivated user token is immediately rejected (403 ACCOUNT_DEACTIVATED)
      await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [patientBId]);
      const deactivatedRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${patientBToken}`);
      expect(deactivatedRes.status).toBe(403);
      expect(deactivatedRes.body.error.code).toBe('ACCOUNT_DEACTIVATED');
    });
  });
});
