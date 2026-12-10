const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../app');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const TEST_EMAILS = [
  'patient@login.test.local',
  'deactivated@login.test.local',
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

async function registerUser({
  name = 'Login Patient',
  email = 'patient@login.test.local',
  password = 'Password123!',
} = {}) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password });
  expect(res.status).toBe(201);
  return res.body.user;
}

describe('POST /api/auth/login and GET /api/auth/me', () => {
  beforeEach(async () => {
    await cleanUsers();
  });

  afterAll(async () => {
    await cleanUsers();
    await db.pool.end();
  });

  describe('POST /api/auth/login', () => {
    it('returns 200, a 1-hour JWT (exp - iat === 3600), and sanitized user without password_hash', async () => {
      const registered = await registerUser();

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: '  PATIENT@Login.Test.Local  ',
          password: 'Password123!',
        });

      expect(response.status).toBe(200);
      expect(typeof response.body.token).toBe('string');
      expect(response.body.user).toEqual({
        id: registered.id,
        name: 'Login Patient',
        email: 'patient@login.test.local',
        role: 'PATIENT',
        createdAt: expect.any(String),
      });
      expect(response.body.user).not.toHaveProperty('password');
      expect(response.body.user).not.toHaveProperty('password_hash');
      expect(response.body.user).not.toHaveProperty('passwordHash');

      const decoded = jwt.verify(response.body.token, process.env.JWT_SECRET);
      expect(decoded.sub).toBe(registered.id);
      expect(decoded.id).toBe(registered.id);
      expect(decoded.role).toBe('PATIENT');
      expect(decoded.exp - decoded.iat).toBe(3600);
    });

    it('returns 401 with generic "Invalid email or password" for a wrong password', async () => {
      await registerUser();

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'patient@login.test.local',
          password: 'WrongPassword1!',
        });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        },
      });
    });

    it('returns 401 with the exact same generic message for a non-existent email', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'nobody@login.test.local',
          password: 'Password123!',
        });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        },
      });
    });

    it('returns 400 VALIDATION_ERROR for missing or invalid fields', async () => {
      const badEmail = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'not-an-email',
          password: 'Password123!',
        });

      expect(badEmail.status).toBe(400);
      expect(badEmail.body.error.code).toBe('VALIDATION_ERROR');
      expect(badEmail.body.error.details.some((d) => d.field === 'email')).toBe(true);

      const emptyPassword = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'patient@login.test.local',
          password: '',
        });

      expect(emptyPassword.status).toBe(400);
      expect(emptyPassword.body.error.code).toBe('VALIDATION_ERROR');
      expect(emptyPassword.body.error.details.some((d) => d.field === 'password')).toBe(true);

      const missingAll = await request(app).post('/api/auth/login').send({});
      expect(missingAll.status).toBe(400);
      expect(missingAll.body.error.code).toBe('VALIDATION_ERROR');
      expect(missingAll.body.error.details.length).toBeGreaterThanOrEqual(2);
    });

    it('rejects a deactivated user with 403 ACCOUNT_DEACTIVATED on login', async () => {
      const user = await registerUser({
        name: 'Deactivated User',
        email: 'deactivated@login.test.local',
      });

      await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [user.id]);

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'deactivated@login.test.local',
          password: 'Password123!',
        });

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Account is deactivated',
        },
      });
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns 200 with user profile when given a valid Bearer token', async () => {
      const registered = await registerUser();
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'patient@login.test.local',
          password: 'Password123!',
        })
        .expect(200);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body).toEqual({
        user: {
          id: registered.id,
          name: 'Login Patient',
          email: 'patient@login.test.local',
          role: 'PATIENT',
          createdAt: expect.any(String),
        },
      });
      expect(meRes.body.user).not.toHaveProperty('password_hash');
    });

    it('returns 401 INVALID_TOKEN when token is missing, malformed, tampered, or expired', async () => {
      const registered = await registerUser();

      const missingRes = await request(app).get('/api/auth/me');
      expect(missingRes.status).toBe(401);
      expect(missingRes.body.error.code).toBe('INVALID_TOKEN');

      const malformedRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Basic abc123');
      expect(malformedRes.status).toBe(401);
      expect(malformedRes.body.error.code).toBe('INVALID_TOKEN');

      const validToken = jwt.sign(
        { sub: registered.id, id: registered.id, role: registered.role },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
      const tamperedToken = `${validToken.slice(0, -4)}zzzz`;
      const tamperedRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tamperedToken}`);
      expect(tamperedRes.status).toBe(401);
      expect(tamperedRes.body.error.code).toBe('INVALID_TOKEN');

      const expiredToken = jwt.sign(
        { sub: registered.id, id: registered.id, role: registered.role },
        process.env.JWT_SECRET,
        { expiresIn: -10 }
      );
      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.error.code).toBe('INVALID_TOKEN');
    });

    it('rejects a deactivated user with 403 ACCOUNT_DEACTIVATED on /api/auth/me', async () => {
      const user = await registerUser({
        name: 'Deactivated Later',
        email: 'deactivated@login.test.local',
      });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'deactivated@login.test.local',
          password: 'Password123!',
        })
        .expect(200);

      await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [user.id]);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.token}`);

      expect(meRes.status).toBe(403);
      expect(meRes.body).toEqual({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Account is deactivated',
        },
      });
    });
  });

  describe('requireRole middleware', () => {
    it('allows users with an allowed role and rejects others with 403 FORBIDDEN', () => {
      const middleware = requireRole('DOCTOR', 'ADMIN');

      const nextAllowed = jest.fn();
      const resAllowed = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      middleware({ user: { id: 1, role: 'DOCTOR' } }, resAllowed, nextAllowed);
      expect(nextAllowed).toHaveBeenCalledTimes(1);
      expect(resAllowed.status).not.toHaveBeenCalled();

      const nextDenied = jest.fn();
      const resDenied = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      middleware({ user: { id: 2, role: 'PATIENT' } }, resDenied, nextDenied);
      expect(nextDenied).not.toHaveBeenCalled();
      expect(resDenied.status).toHaveBeenCalledWith(403);
      expect(resDenied.json).toHaveBeenCalledWith({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    });
  });
});
