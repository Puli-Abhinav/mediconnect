const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../app');
const db = require('../db');

const TEST_PASSWORD = 'Password123!';

const TEST_EMAILS = [
  'admin@departments.test.local',
  'doctor@departments.test.local',
  'patient@departments.test.local',
];

const TEST_DEPARTMENT_NAMES = [
  'FR6 Alpha Clinic',
  'FR6 Neurology',
  'FR6 Pediatrics',
  'FR6 Updated Pediatrics',
  'FR6 Oncology',
  'FR6 Radiology',
  'FR6 Zebra Clinic',
];

const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];

const createdDepartmentIds = [];

function signToken(user) {
  return jwt.sign(
    { sub: user.id, id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function createUser({ name, email, role }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     RETURNING id, name, email, role`,
    [name, email, passwordHash, role]
  );
  return result.rows[0];
}

async function cleanTestData() {
  if (createdDepartmentIds.length > 0) {
    await db.query(
      `DELETE FROM departments
       WHERE id = ANY($1)
         AND name <> ALL($2)`,
      [createdDepartmentIds, SEEDED_DEPARTMENTS]
    );
    createdDepartmentIds.length = 0;
  }

  await db.query(
    `DELETE FROM departments
     WHERE name = ANY($1)
       AND name <> ALL($2)`,
    [TEST_DEPARTMENT_NAMES, SEEDED_DEPARTMENTS]
  );

  await db.query('DELETE FROM users WHERE email = ANY($1)', [TEST_EMAILS]);
}

describe('FR-6: Departments API (/api/departments)', () => {
  let adminToken;
  let doctorToken;
  let patientToken;

  beforeAll(async () => {
    await cleanTestData();

    const admin = await createUser({
      name: 'Test Admin',
      email: 'admin@departments.test.local',
      role: 'ADMIN',
    });
    const doctor = await createUser({
      name: 'Test Doctor',
      email: 'doctor@departments.test.local',
      role: 'DOCTOR',
    });
    const patient = await createUser({
      name: 'Test Patient',
      email: 'patient@departments.test.local',
      role: 'PATIENT',
    });

    adminToken = signToken(admin);
    doctorToken = signToken(doctor);
    patientToken = signToken(patient);
  });

  afterAll(async () => {
    await cleanTestData();
    await db.pool.end();
  });

  describe('GET /api/departments', () => {
    it('returns 401 INVALID_TOKEN when unauthenticated', async () => {
      const response = await request(app).get('/api/departments');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid or expired token',
        },
      });
    });

    it('returns 200 and departments ordered alphabetically by name for any authenticated user', async () => {
      const zRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Zebra Clinic', description: 'Zebra test dept' })
        .expect(201);
      createdDepartmentIds.push(zRes.body.department.id);

      const aRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Alpha Clinic', description: 'Alpha test dept' })
        .expect(201);
      createdDepartmentIds.push(aRes.body.department.id);

      for (const token of [patientToken, doctorToken, adminToken]) {
        const res = await request(app)
          .get('/api/departments')
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.departments)).toBe(true);

        const names = res.body.departments.map((d) => d.name);
        expect(names.indexOf('FR6 Alpha Clinic')).toBeGreaterThanOrEqual(0);
        expect(names.indexOf('FR6 Zebra Clinic')).toBeGreaterThan(
          names.indexOf('FR6 Alpha Clinic')
        );
        expect(res.body.departments[0]).toMatchObject({
          id: expect.any(Number),
          name: expect.any(String),
          createdAt: expect.any(String),
        });
        expect(
          res.body.departments[0].description === null ||
            typeof res.body.departments[0].description === 'string'
        ).toBe(true);
      }
    });
  });

  describe('POST /api/departments', () => {
    it('allows ADMIN to create a new department and returns 201', async () => {
      const response = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '  FR6 Neurology  ',
          description: '  Brain and nervous system care  ',
        });

      expect(response.status).toBe(201);
      expect(response.body.department).toEqual({
        id: expect.any(Number),
        name: 'FR6 Neurology',
        description: 'Brain and nervous system care',
        createdAt: expect.any(String),
      });

      createdDepartmentIds.push(response.body.department.id);
    });

    it('defaults omitted description to null when creating a department', async () => {
      const response = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Oncology' });

      expect(response.status).toBe(201);
      expect(response.body.department).toEqual({
        id: expect.any(Number),
        name: 'FR6 Oncology',
        description: null,
        createdAt: expect.any(String),
      });

      createdDepartmentIds.push(response.body.department.id);
    });

    it('returns 409 DUPLICATE_DEPARTMENT when creating a duplicate name (case-insensitive)', async () => {
      const exactDup = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Neurology', description: 'Duplicate exact' });

      expect(exactDup.status).toBe(409);
      expect(exactDup.body).toEqual({
        error: {
          code: 'DUPLICATE_DEPARTMENT',
          message: 'A department with this name already exists',
        },
      });

      const caseDup = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'fr6 NEUROLOGY', description: 'Duplicate casing' });

      expect(caseDup.status).toBe(409);
      expect(caseDup.body).toEqual({
        error: {
          code: 'DUPLICATE_DEPARTMENT',
          message: 'A department with this name already exists',
        },
      });
    });

    it('returns 400 VALIDATION_ERROR when name is missing, blank, too short, or too long', async () => {
      const missingRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ description: 'Missing name' });

      expect(missingRes.status).toBe(400);
      expect(missingRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(missingRes.body.error.details)).toBe(true);
      expect(missingRes.body.error.details.some((d) => d.field === 'name')).toBe(true);

      const blankRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '   ' });

      expect(blankRes.status).toBe(400);
      expect(blankRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(blankRes.body.error.details.some((d) => d.field === 'name')).toBe(true);

      const shortRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'A' });

      expect(shortRes.status).toBe(400);
      expect(shortRes.body.error.code).toBe('VALIDATION_ERROR');

      const longRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'x'.repeat(101) });

      expect(longRes.status).toBe(400);
      expect(longRes.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('enforces RBAC: PATIENT and DOCTOR receive 403 FORBIDDEN on POST /api/departments', async () => {
      const patientRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${patientToken}`)
        .send({ name: 'FR6 Radiology' });

      expect(patientRes.status).toBe(403);
      expect(patientRes.body).toEqual({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });

      const doctorRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ name: 'FR6 Radiology' });

      expect(doctorRes.status).toBe(403);
      expect(doctorRes.body).toEqual({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    });
  });

  describe('PATCH /api/departments/:id', () => {
    let targetDepartment;

    beforeAll(async () => {
      const createRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'FR6 Pediatrics',
          description: 'Initial child care description',
        })
        .expect(201);

      targetDepartment = createRes.body.department;
      createdDepartmentIds.push(targetDepartment.id);
    });

    it('allows ADMIN to update description and/or name and returns 200', async () => {
      const descOnlyRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ description: '  Updated child and adolescent care  ' });

      expect(descOnlyRes.status).toBe(200);
      expect(descOnlyRes.body.department).toEqual({
        id: targetDepartment.id,
        name: 'FR6 Pediatrics',
        description: 'Updated child and adolescent care',
        createdAt: targetDepartment.createdAt,
      });

      const bothRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: '  FR6 Updated Pediatrics  ',
          description: 'Comprehensive pediatric care',
        });

      expect(bothRes.status).toBe(200);
      expect(bothRes.body.department).toEqual({
        id: targetDepartment.id,
        name: 'FR6 Updated Pediatrics',
        description: 'Comprehensive pediatric care',
        createdAt: targetDepartment.createdAt,
      });
    });

    it('returns 400 VALIDATION_ERROR for invalid :id, empty body, or invalid fields', async () => {
      const badIdRes = await request(app)
        .patch('/api/departments/not-an-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Radiology' });

      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(badIdRes.body.error.details.some((d) => d.field === 'id')).toBe(true);

      const zeroIdRes = await request(app)
        .patch('/api/departments/0')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Radiology' });

      expect(zeroIdRes.status).toBe(400);
      expect(zeroIdRes.body.error.code).toBe('VALIDATION_ERROR');

      const emptyBodyRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(emptyBodyRes.status).toBe(400);
      expect(emptyBodyRes.body.error.code).toBe('VALIDATION_ERROR');

      const blankNameRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '   ' });

      expect(blankNameRes.status).toBe(400);
      expect(blankNameRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(blankNameRes.body.error.details.some((d) => d.field === 'name')).toBe(true);
    });

    it('returns 404 DEPARTMENT_NOT_FOUND for a non-existent ID', async () => {
      const response = await request(app)
        .patch('/api/departments/999999999')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'FR6 Radiology' });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: 'DEPARTMENT_NOT_FOUND',
          message: 'Department not found',
        },
      });
    });

    it('returns 409 DUPLICATE_DEPARTMENT when updating name collides with another department (case-insensitive)', async () => {
      const response = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'fr6 neurology' });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'DUPLICATE_DEPARTMENT',
          message: 'A department with this name already exists',
        },
      });
    });

    it('enforces RBAC: PATIENT and DOCTOR receive 403 FORBIDDEN on PATCH /api/departments/:id', async () => {
      const patientRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${patientToken}`)
        .send({ description: 'Unauthorized edit' });

      expect(patientRes.status).toBe(403);
      expect(patientRes.body).toEqual({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });

      const doctorRes = await request(app)
        .patch(`/api/departments/${targetDepartment.id}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ description: 'Unauthorized edit' });

      expect(doctorRes.status).toBe(403);
      expect(doctorRes.body).toEqual({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    });
  });
});
