const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const db = require('../db');
const usersDb = require('../db/users');

const TEST_EMAILS = [
  'asha@example.com',
  'asha@x.com',
  'admin.attempt@example.com',
  'trimmed@example.com',
];

const isDedicatedTestDb = Boolean(
  process.env.TEST_DATABASE_URL ||
  process.env.CI ||
  (process.env.DATABASE_URL &&
    (process.env.DATABASE_URL.includes('localhost') ||
      process.env.DATABASE_URL.includes('127.0.0.1')))
);

async function cleanUsers() {
  if (isDedicatedTestDb) {
    await db.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  } else {
    await db.query('DELETE FROM users WHERE email = ANY($1)', [TEST_EMAILS]);
  }
}

describe('POST /api/auth/register', () => {
  beforeEach(async () => {
    await cleanUsers();
  });

  afterAll(async () => {
    await cleanUsers();
    await db.pool.end();
  });

  it('registers a new patient and returns 201 with role PATIENT', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'Password123!',
      });

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty('user');
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'PATIENT',
      createdAt: expect.any(String),
    });
  });

  it('trims name and email and lowercases email', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: '  Trimmed User  ',
        email: '  TRIMMED@Example.COM  ',
        password: 'Password123!',
      });

    expect(response.status).toBe(201);
    expect(response.body.user.name).toBe('Trimmed User');
    expect(response.body.user.email).toBe('trimmed@example.com');
  });

  it('does not include password or password_hash in the response body', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'Password123!',
      });

    expect(response.status).toBe(201);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('password_hash');
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('password_hash');
  });

  it('stores the password as a bcrypt hash rather than plain text', async () => {
    const plainPassword = 'Password123!';
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: plainPassword,
      });

    expect(response.status).toBe(201);

    const dbResult = await db.query('SELECT password_hash FROM users WHERE id = $1', [
      response.body.user.id,
    ]);
    expect(dbResult.rows).toHaveLength(1);

    const storedHash = dbResult.rows[0].password_hash;
    expect(storedHash).not.toBe(plainPassword);
    expect(storedHash).toMatch(/^\$2[aby]\$10\$/);
    await expect(bcrypt.compare(plainPassword, storedHash)).resolves.toBe(true);
  });

  it('returns 409 when registering with a duplicate email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'Password123!',
      })
      .expect(201);

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Another User',
        email: 'asha@example.com',
        password: 'DifferentPassword1!',
      });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({
      error: {
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists',
      },
    });
  });

  it('returns 409 for the same email in different letter case', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha',
        email: 'Asha@x.com',
        password: 'Password123!',
      })
      .expect(201);

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Two',
        email: 'asha@x.com',
        password: 'Password123!',
      });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({
      error: {
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists',
      },
    });
  });

  it('returns 400 when password is 7 characters', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: '1234567',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(response.body.error.details)).toBe(true);
    expect(response.body.error.details.some((d) => d.field === 'password')).toBe(true);
  });

  it('returns 400 when password exceeds 72 characters', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'a'.repeat(73),
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.some((d) => d.field === 'password')).toBe(true);
  });

  it('returns 400 when email is invalid', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'not-an-email',
        password: 'Password123!',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.some((d) => d.field === 'email')).toBe(true);
  });

  it('returns 400 when name is missing, blank, or exceeds 100 characters', async () => {
    const missingName = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'asha@example.com',
        password: 'Password123!',
      });

    expect(missingName.status).toBe(400);
    expect(missingName.body.error.code).toBe('VALIDATION_ERROR');
    expect(missingName.body.error.details.some((d) => d.field === 'name')).toBe(true);

    const blankName = await request(app)
      .post('/api/auth/register')
      .send({
        name: '   ',
        email: 'asha@example.com',
        password: 'Password123!',
      });

    expect(blankName.status).toBe(400);
    expect(blankName.body.error.code).toBe('VALIDATION_ERROR');

    const longName = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'a'.repeat(101),
        email: 'asha@example.com',
        password: 'Password123!',
      });

    expect(longName.status).toBe(400);
    expect(longName.body.error.code).toBe('VALIDATION_ERROR');
    expect(longName.body.error.details.some((d) => d.field === 'name')).toBe(true);
  });

  it('ignores role in request body and always creates a PATIENT', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Privilege Test',
        email: 'admin.attempt@example.com',
        password: 'Password123!',
        role: 'ADMIN',
      });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('PATIENT');

    const dbResult = await db.query('SELECT role FROM users WHERE id = $1', [
      response.body.user.id,
    ]);
    expect(dbResult.rows[0].role).toBe('PATIENT');
  });

  it('returns generic 500 without leaking internal error details on unexpected errors', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const dbSpy = jest
      .spyOn(usersDb, 'createPatientUser')
      .mockRejectedValueOnce(new Error('sensitive PostgreSQL relation error'));

    try {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Asha Rao',
          email: 'asha@example.com',
          password: 'Password123!',
        });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An internal server error occurred',
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('PostgreSQL');
    } finally {
      dbSpy.mockRestore();
      consoleSpy.mockRestore();
    }
  });
});
