const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const db = require('../db');

const TEST_PASSWORD = 'Password123!';
const TEST_DEPARTMENT_NAME = 'FR7 Cardiology Test';

const TEST_EMAILS = [
  'admin@doctors.test.local',
  'patient@doctors.test.local',
  'dr.new@doctors.test.local',
  'dr.login@doctors.test.local',
  'dr.dup@doctors.test.local',
  'dr.rollback@doctors.test.local',
  'dr.role@doctors.test.local',
  'dr.zeroexp@doctors.test.local',
];

async function cleanTestData() {
  // Deleting users cascades to doctors via ON DELETE CASCADE.
  await db.query('DELETE FROM users WHERE email = ANY($1)', [TEST_EMAILS]);
  await db.query('DELETE FROM departments WHERE name = $1', [TEST_DEPARTMENT_NAME]);
}

async function seedUserInDb({ name, email, role }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     RETURNING id, name, email, role`,
    [name, email, passwordHash, role]
  );
  return result.rows[0];
}

async function loginAndGetToken(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: TEST_PASSWORD })
    .expect(200);
  return res.body.token;
}

describe('FR-7: Doctor creation API (POST /api/doctors)', () => {
  let adminToken;
  let patientToken;
  let departmentId;

  beforeAll(async () => {
    await cleanTestData();

    await seedUserInDb({
      name: 'FR7 Admin',
      email: 'admin@doctors.test.local',
      role: 'ADMIN',
    });
    await seedUserInDb({
      name: 'FR7 Patient',
      email: 'patient@doctors.test.local',
      role: 'PATIENT',
    });

    const deptResult = await db.query(
      `INSERT INTO departments (name, description)
       VALUES ($1, $2)
       RETURNING id`,
      [TEST_DEPARTMENT_NAME, 'Department for FR-7 doctor tests']
    );
    departmentId = deptResult.rows[0].id;

    adminToken = await loginAndGetToken('admin@doctors.test.local');
    patientToken = await loginAndGetToken('patient@doctors.test.local');
  });

  beforeEach(async () => {
    await db.query(
      'DELETE FROM users WHERE email = ANY($1)',
      [TEST_EMAILS.filter((e) => !e.startsWith('admin@') && !e.startsWith('patient@'))]
    );
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  it('allows ADMIN to create a doctor linked to a department and returns 201', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: '  Dr. Neha Kapoor  ',
        email: '  DR.NEW@Doctors.Test.Local ',
        password: TEST_PASSWORD,
        departmentId,
        qualification: '  MD, DM Cardiology  ',
        experienceYears: 11,
      });

    expect(response.status).toBe(201);
    expect(response.body.doctor).toEqual({
      id: expect.any(Number),
      userId: expect.any(Number),
      name: 'Dr. Neha Kapoor',
      email: 'dr.new@doctors.test.local',
      role: 'DOCTOR',
      departmentId,
      departmentName: TEST_DEPARTMENT_NAME,
      qualification: 'MD, DM Cardiology',
      experienceYears: 11,
      createdAt: expect.any(String),
    });

    const doctorRow = await db.query(
      'SELECT user_id, department_id, qualification, experience_years FROM doctors WHERE id = $1',
      [response.body.doctor.id]
    );
    expect(doctorRow.rows).toHaveLength(1);
    expect(doctorRow.rows[0]).toEqual({
      user_id: response.body.doctor.userId,
      department_id: departmentId,
      qualification: 'MD, DM Cardiology',
      experience_years: 11,
    });
  });

  it('allows the newly created doctor to log in via POST /api/auth/login with role DOCTOR', async () => {
    await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Login Test',
        email: 'dr.login@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MBBS, MD',
        experienceYears: 5,
      })
      .expect(201);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'dr.login@doctors.test.local',
        password: TEST_PASSWORD,
      });

    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.token).toBe('string');
    expect(loginRes.body.user.role).toBe('DOCTOR');
    expect(loginRes.body.user.email).toBe('dr.login@doctors.test.local');
  });

  it('never returns password or password_hash and stores password as a bcrypt hash', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Hash Check',
        email: 'dr.new@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MBBS, MS',
      });

    expect(response.status).toBe(201);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('password_hash');
    expect(response.body.doctor).not.toHaveProperty('password');
    expect(response.body.doctor).not.toHaveProperty('password_hash');
    expect(response.body.doctor.experienceYears).toBeNull();

    const userRow = await db.query('SELECT password_hash FROM users WHERE id = $1', [
      response.body.doctor.userId,
    ]);
    expect(userRow.rows).toHaveLength(1);
    expect(userRow.rows[0].password_hash).not.toBe(TEST_PASSWORD);
    expect(userRow.rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/);
    await expect(bcrypt.compare(TEST_PASSWORD, userRow.rows[0].password_hash)).resolves.toBe(true);
  });

  it('rejects a PATIENT trying to create a doctor with 403 FORBIDDEN', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        name: 'Dr. Unauthorized',
        email: 'dr.new@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MBBS',
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action',
      },
    });
  });

  it('rejects unauthenticated requests with 401 INVALID_TOKEN', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .send({
        name: 'Dr. No Token',
        email: 'dr.new@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MBBS',
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 409 EMAIL_TAKEN for duplicate email in different letter case and creates no extra doctors row', async () => {
    await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. First',
        email: 'dr.dup@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MD Cardiology',
      })
      .expect(201);

    const beforeCountRes = await db.query(
      'SELECT COUNT(*)::int AS count FROM doctors WHERE department_id = $1',
      [departmentId]
    );

    const dupRes = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Second',
        email: 'DR.DUP@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MD Cardiology',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body).toEqual({
      error: {
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists',
      },
    });

    const afterCountRes = await db.query(
      'SELECT COUNT(*)::int AS count FROM doctors WHERE department_id = $1',
      [departmentId]
    );
    expect(afterCountRes.rows[0].count).toBe(beforeCountRes.rows[0].count);
  });

  it('returns 400 DEPARTMENT_NOT_FOUND for non-existent departmentId and rolls back so NO users row is created', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Rollback',
        email: 'dr.rollback@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId: 999999999,
        qualification: 'MBBS, MD',
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'DEPARTMENT_NOT_FOUND',
        message: 'Selected department does not exist',
      },
    });

    const userRow = await db.query('SELECT id FROM users WHERE email = $1', [
      'dr.rollback@doctors.test.local',
    ]);
    expect(userRow.rows).toHaveLength(0);
  });

  it('rolls back the users insert if inserting into doctors fails mid-transaction', async () => {
    const originalConnect = db.pool.connect.bind(db.pool);
    let querySpy;
    const connectSpy = jest.spyOn(db.pool, 'connect').mockImplementation((...connectArgs) => {
      // Forward callback-style pool.connect calls used internally by pool.query (e.g. authenticate).
      if (typeof connectArgs[0] === 'function') {
        return originalConnect(...connectArgs);
      }

      return originalConnect().then((client) => {
        const originalQuery = client.query.bind(client);
        querySpy = jest.spyOn(client, 'query').mockImplementation((...args) => {
          const sql = args[0];
          if (typeof sql === 'string' && sql.includes('INSERT INTO doctors')) {
            const fkErr = new Error('Simulated foreign key violation on doctors');
            fkErr.code = '23503';
            return Promise.reject(fkErr);
          }
          return originalQuery(...args);
        });
        return client;
      });
    });

    try {
      const response = await request(app)
        .post('/api/doctors')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Dr. Tx Rollback',
          email: 'dr.rollback@doctors.test.local',
          password: TEST_PASSWORD,
          departmentId,
          qualification: 'MBBS, MD',
        });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('DEPARTMENT_NOT_FOUND');

      const userRow = await db.query('SELECT id FROM users WHERE email = $1', [
        'dr.rollback@doctors.test.local',
      ]);
      expect(userRow.rows).toHaveLength(0);
    } finally {
      if (querySpy) {
        querySpy.mockRestore();
      }
      connectSpy.mockRestore();
    }
  });

  it('returns 400 VALIDATION_ERROR when password is 7 characters', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Short Password',
        email: 'dr.new@doctors.test.local',
        password: '1234567',
        departmentId,
        qualification: 'MBBS, MD',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.some((d) => d.field === 'password')).toBe(true);
  });

  it('returns 400 VALIDATION_ERROR when qualification is missing or invalid', async () => {
    const missingRes = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. No Qual',
        email: 'dr.new@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
      });

    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(missingRes.body.error.details.some((d) => d.field === 'qualification')).toBe(true);

    const shortRes = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Short Qual',
        email: 'dr.new@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'M',
      });

    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('ignores role: "ADMIN" in the body and always creates a DOCTOR', async () => {
    const response = await request(app)
      .post('/api/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dr. Role Override',
        email: 'dr.role@doctors.test.local',
        password: TEST_PASSWORD,
        departmentId,
        qualification: 'MD General Medicine',
        experienceYears: 0,
        role: 'ADMIN',
      });

    expect(response.status).toBe(201);
    expect(response.body.doctor.role).toBe('DOCTOR');
    expect(response.body.doctor.experienceYears).toBe(0);

    const userRow = await db.query('SELECT role FROM users WHERE id = $1', [
      response.body.doctor.userId,
    ]);
    expect(userRow.rows[0].role).toBe('DOCTOR');
  });
});
