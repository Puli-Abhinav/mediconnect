const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../app');
const db = require('../db');

const TEST_PASSWORD = 'Password123!';

const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];
const TEST_DEPARTMENTS = [
  { name: 'FR8 Neurology Test', description: 'FR8 test department 1' },
  { name: 'FR8 Gastroenterology Test', description: 'FR8 test department 2' },
];

const TEST_USERS = {
  admin: { name: 'FR8 Admin', email: 'admin@doctors-fr8.test.local', role: 'ADMIN' },
  patient: { name: 'FR8 Patient', email: 'patient@doctors-fr8.test.local', role: 'PATIENT' },
  viewerDoctor: { name: 'FR8 Viewer Doctor', email: 'viewer.doc@doctors-fr8.test.local', role: 'DOCTOR' },
  deactivatedUser: {
    name: 'FR8 Deactivated User',
    email: 'deactivated@doctors-fr8.test.local',
    role: 'PATIENT',
    isActive: false,
  },
};

const TEST_DOCTORS = [
  {
    key: 'alpha',
    name: 'Dr. FR8 Alpha',
    email: 'dr.alpha@doctors-fr8.test.local',
    deptIndex: 0,
    qualification: 'MD Neurology',
    experienceYears: 10,
    isActive: true,
  },
  {
    key: 'beta',
    name: 'Dr. FR8 Beta',
    email: 'dr.beta@doctors-fr8.test.local',
    deptIndex: 0,
    qualification: 'DM Neurology',
    experienceYears: 7,
    isActive: true,
  },
  {
    key: 'gamma',
    name: 'Dr. FR8 Gamma',
    email: 'dr.gamma@doctors-fr8.test.local',
    deptIndex: 0,
    qualification: 'MBBS, MD',
    experienceYears: 5,
    isActive: true,
  },
  {
    key: 'delta',
    name: 'Dr. FR8 Delta',
    email: 'dr.delta@doctors-fr8.test.local',
    deptIndex: 1,
    qualification: 'MD Gastroenterology',
    experienceYears: 12,
    isActive: true,
  },
  {
    key: 'inactive',
    name: 'Dr. FR8 Inactive',
    email: 'dr.inactive@doctors-fr8.test.local',
    deptIndex: 0,
    qualification: 'MBBS',
    experienceYears: 3,
    isActive: false,
  },
];

const ALL_TEST_EMAILS = [
  ...Object.values(TEST_USERS).map((u) => u.email),
  ...TEST_DOCTORS.map((d) => d.email),
];

function signToken(user) {
  return jwt.sign(
    { sub: user.id, id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function cleanTestData() {
  // Deleting users cascades to doctors via ON DELETE CASCADE.
  await db.query('DELETE FROM users WHERE email = ANY($1)', [ALL_TEST_EMAILS]);
  await db.query(
    `DELETE FROM departments
     WHERE name = ANY($1)
       AND name <> ALL($2)`,
    [TEST_DEPARTMENTS.map((d) => d.name), SEEDED_DEPARTMENTS]
  );
}

describe('FR-8: Doctor search, department filter, and pagination (GET /api/doctors)', () => {
  let adminToken;
  let patientToken;
  let doctorToken;
  let deactivatedToken;
  let deptIds = [];
  let createdDoctors = {};

  beforeAll(async () => {
    await cleanTestData();

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

    const deptRes = await db.query(
      `INSERT INTO departments (name, description)
       VALUES ($1, $2), ($3, $4)
       RETURNING id, name`,
      [
        TEST_DEPARTMENTS[0].name,
        TEST_DEPARTMENTS[0].description,
        TEST_DEPARTMENTS[1].name,
        TEST_DEPARTMENTS[1].description,
      ]
    );
    const deptIdByName = new Map(deptRes.rows.map((r) => [r.name, r.id]));
    deptIds = TEST_DEPARTMENTS.map((d) => deptIdByName.get(d.name));

    const userSpecs = [
      { ...TEST_USERS.admin, isActive: true },
      { ...TEST_USERS.patient, isActive: true },
      { ...TEST_USERS.viewerDoctor, isActive: true },
      { ...TEST_USERS.deactivatedUser },
      ...TEST_DOCTORS.map((d) => ({
        name: d.name,
        email: d.email,
        role: 'DOCTOR',
        isActive: d.isActive,
      })),
    ];

    const userValues = [];
    const userPlaceholders = userSpecs.map((u, idx) => {
      const base = idx * 5;
      userValues.push(u.name, u.email, passwordHash, u.role, u.isActive);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
    });

    const usersRes = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ${userPlaceholders.join(', ')}
       RETURNING id, name, email, role, is_active, created_at`,
      userValues
    );

    const usersByEmail = new Map(usersRes.rows.map((u) => [u.email, u]));
    const adminUser = usersByEmail.get(TEST_USERS.admin.email);
    const patientUser = usersByEmail.get(TEST_USERS.patient.email);
    const viewerDoctorUser = usersByEmail.get(TEST_USERS.viewerDoctor.email);
    const deactivatedUser = usersByEmail.get(TEST_USERS.deactivatedUser.email);

    adminToken = signToken(adminUser);
    patientToken = signToken(patientUser);
    doctorToken = signToken(viewerDoctorUser);
    deactivatedToken = signToken(deactivatedUser);

    const doctorSpecs = [
      {
        key: 'viewerDoctor',
        user: viewerDoctorUser,
        deptIndex: 1,
        qualification: 'MD Internal Medicine',
        experienceYears: 4,
      },
      ...TEST_DOCTORS.map((doc) => ({
        key: doc.key,
        user: usersByEmail.get(doc.email),
        deptIndex: doc.deptIndex,
        qualification: doc.qualification,
        experienceYears: doc.experienceYears,
      })),
    ];

    const docValues = [];
    const docPlaceholders = doctorSpecs.map((d, idx) => {
      const base = idx * 4;
      docValues.push(d.user.id, deptIds[d.deptIndex], d.qualification, d.experienceYears);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    });

    const docsRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ${docPlaceholders.join(', ')}
       RETURNING id, user_id, department_id, qualification, experience_years, created_at`,
      docValues
    );

    const docsByUserId = new Map(docsRes.rows.map((r) => [r.user_id, r]));
    for (const spec of doctorSpecs) {
      const docRow = docsByUserId.get(spec.user.id);
      createdDoctors[spec.key] = {
        ...docRow,
        name: spec.user.name,
        email: spec.user.email,
        role: spec.user.role,
        departmentName: TEST_DEPARTMENTS[spec.deptIndex].name,
      };
    }
  }, 15000);

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  }, 15000);

  it('rejects unauthenticated requests with 401 INVALID_TOKEN', async () => {
    const response = await request(app).get('/api/doctors');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token',
      },
    });
  });

  it('rejects deactivated users with 403 ACCOUNT_DEACTIVATED', async () => {
    const response = await request(app)
      .get('/api/doctors')
      .set('Authorization', `Bearer ${deactivatedToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Account is deactivated',
      },
    });
  });

  it('allows authenticated PATIENT, DOCTOR, and ADMIN to query GET /api/doctors', async () => {
    for (const token of [patientToken, doctorToken, adminToken]) {
      const response = await request(app)
        .get('/api/doctors')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body.doctors)).toBe(true);
      expect(response.body.pagination).toEqual({
        page: 1,
        limit: 10,
        total: expect.any(Number),
        totalPages: expect.any(Number),
      });
      expect(response.body.pagination.total).toBeGreaterThanOrEqual(5);
      expect(response.body.pagination.totalPages).toBe(
        Math.ceil(response.body.pagination.total / 10)
      );
    }
  });

  it('preserves FR-7 doctor fields, excludes inactive doctors, and never exposes password_hash', async () => {
    const response = await request(app)
      .get('/api/doctors')
      .query({ search: 'FR8', limit: 20 })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(response.status).toBe(200);
    const returnedNames = response.body.doctors.map((d) => d.name);
    expect(returnedNames).toEqual([
      'Dr. FR8 Alpha',
      'Dr. FR8 Beta',
      'Dr. FR8 Delta',
      'Dr. FR8 Gamma',
      'FR8 Viewer Doctor',
    ]);
    expect(returnedNames).not.toContain('Dr. FR8 Inactive');

    const alpha = response.body.doctors[0];
    expect(alpha).toEqual({
      id: createdDoctors.alpha.id,
      userId: createdDoctors.alpha.user_id,
      name: 'Dr. FR8 Alpha',
      email: 'dr.alpha@doctors-fr8.test.local',
      role: 'DOCTOR',
      departmentId: deptIds[0],
      departmentName: TEST_DEPARTMENTS[0].name,
      qualification: 'MD Neurology',
      experienceYears: 10,
      createdAt: expect.any(String),
    });

    for (const doctor of response.body.doctors) {
      expect(doctor).not.toHaveProperty('password');
      expect(doctor).not.toHaveProperty('password_hash');
      expect(doctor).not.toHaveProperty('passwordHash');
    }
  });

  it('supports case-insensitive partial name search with ?search= and ?q= fallback', async () => {
    const searchRes = await request(app)
      .get('/api/doctors')
      .query({ search: '  fr8 alp  ' })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.doctors).toHaveLength(1);
    expect(searchRes.body.doctors[0].name).toBe('Dr. FR8 Alpha');
    expect(searchRes.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const qRes = await request(app)
      .get('/api/doctors')
      .query({ q: 'FR8 GAM' })
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(qRes.status).toBe(200);
    expect(qRes.body.doctors).toHaveLength(1);
    expect(qRes.body.doctors[0].name).toBe('Dr. FR8 Gamma');
    expect(qRes.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it('filters strictly by ?departmentId= and excludes inactive doctors in that department', async () => {
    const response = await request(app)
      .get('/api/doctors')
      .query({ departmentId: deptIds[0] })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(response.status).toBe(200);
    expect(response.body.doctors.map((d) => d.name)).toEqual([
      'Dr. FR8 Alpha',
      'Dr. FR8 Beta',
      'Dr. FR8 Gamma',
    ]);
    expect(response.body.doctors.every((d) => d.departmentId === deptIds[0])).toBe(true);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 3,
      totalPages: 1,
    });
  });

  it('supports combined ?search= and ?departmentId= filtering', async () => {
    const matchRes = await request(app)
      .get('/api/doctors')
      .query({ search: 'delta', departmentId: deptIds[1] })
      .set('Authorization', `Bearer ${adminToken}`);

    expect(matchRes.status).toBe(200);
    expect(matchRes.body.doctors).toHaveLength(1);
    expect(matchRes.body.doctors[0].name).toBe('Dr. FR8 Delta');
    expect(matchRes.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const mismatchRes = await request(app)
      .get('/api/doctors')
      .query({ search: 'delta', departmentId: deptIds[0] })
      .set('Authorization', `Bearer ${adminToken}`);

    expect(mismatchRes.status).toBe(200);
    expect(mismatchRes.body.doctors).toEqual([]);
    expect(mismatchRes.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
    });
  });

  it('slices results and computes total and totalPages accurately across pages and caps limit at 50', async () => {
    const page1Res = await request(app)
      .get('/api/doctors')
      .query({ search: 'Dr. FR8', page: 1, limit: 2 })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(page1Res.status).toBe(200);
    expect(page1Res.body.doctors.map((d) => d.name)).toEqual([
      'Dr. FR8 Alpha',
      'Dr. FR8 Beta',
    ]);
    expect(page1Res.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });

    const page2Res = await request(app)
      .get('/api/doctors')
      .query({ search: 'Dr. FR8', page: 2, limit: 2 })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(page2Res.status).toBe(200);
    expect(page2Res.body.doctors.map((d) => d.name)).toEqual([
      'Dr. FR8 Delta',
      'Dr. FR8 Gamma',
    ]);
    expect(page2Res.body.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 4,
      totalPages: 2,
    });

    const cappedLimitRes = await request(app)
      .get('/api/doctors')
      .query({ search: 'Dr. FR8', limit: 100 })
      .set('Authorization', `Bearer ${patientToken}`);

    expect(cappedLimitRes.status).toBe(200);
    expect(cappedLimitRes.body.pagination.limit).toBe(50);
    expect(cappedLimitRes.body.pagination.total).toBe(4);
    expect(cappedLimitRes.body.pagination.totalPages).toBe(1);
  });

  it('returns 400 VALIDATION_ERROR for invalid page, limit, or departmentId query parameters', async () => {
    const invalidCases = [
      { query: { page: '0' }, field: 'page' },
      { query: { page: 'abc' }, field: 'page' },
      { query: { limit: '-1' }, field: 'limit' },
      { query: { limit: '0' }, field: 'limit' },
      { query: { departmentId: 'invalid' }, field: 'departmentId' },
      { query: { departmentId: '0' }, field: 'departmentId' },
    ];

    for (const { query, field } of invalidCases) {
      const response = await request(app)
        .get('/api/doctors')
        .query(query)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: expect.arrayContaining([
          expect.objectContaining({
            field,
            message: expect.any(String),
          }),
        ]),
      });
    }
  });
});
