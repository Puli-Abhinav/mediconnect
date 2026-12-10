const express = require('express');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../app');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const TEST_PASSWORD = 'Password123!';

const TEST_EMAILS = [
  'patient@deactivated.test.local',
  'doctor@deactivated.test.local',
  'admin@deactivated.test.local',
];

async function cleanTestUsers() {
  await db.query('DELETE FROM users WHERE email = ANY($1)', [TEST_EMAILS]);
}

async function createUserInDb({ name, email, role = 'PATIENT', isActive = true }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, is_active, created_at`,
    [name, email, passwordHash, role, isActive]
  );
  return result.rows[0];
}

describe('FR-5: Deactivated user enforcement', () => {
  beforeEach(async () => {
    await cleanTestUsers();
  });

  afterAll(async () => {
    await cleanTestUsers();
    await db.pool.end();
  });

  it('blocks login for a deactivated user with 403 ACCOUNT_DEACTIVATED and issues no token', async () => {
    await createUserInDb({
      name: 'Deactivated Patient',
      email: 'patient@deactivated.test.local',
      role: 'PATIENT',
      isActive: false,
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Account is deactivated',
      },
    });
    expect(response.body).not.toHaveProperty('token');
    expect(response.body).not.toHaveProperty('user');
  });

  it('does not leak deactivation status when a deactivated user submits a wrong password', async () => {
    await createUserInDb({
      name: 'Deactivated Patient',
      email: 'patient@deactivated.test.local',
      role: 'PATIENT',
      isActive: false,
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: 'WrongPassword999!',
      });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      },
    });
  });

  it('immediately revokes access on GET /api/auth/me when an active user is deactivated mid-session', async () => {
    const user = await createUserInDb({
      name: 'Mid-Session Patient',
      email: 'patient@deactivated.test.local',
      role: 'PATIENT',
      isActive: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: TEST_PASSWORD,
      })
      .expect(200);

    const token = loginRes.body.token;
    expect(typeof token).toBe('string');

    const activeMeRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(activeMeRes.status).toBe(200);
    expect(activeMeRes.body.user.id).toBe(user.id);

    await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [user.id]);

    const deactivatedMeRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(deactivatedMeRes.status).toBe(403);
    expect(deactivatedMeRes.body).toEqual({
      error: {
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Account is deactivated',
      },
    });
  });

  it('rejects a deactivated DOCTOR or ADMIN on role-guarded routes before invoking the route handler', async () => {
    const doctor = await createUserInDb({
      name: 'Deactivated Doctor',
      email: 'doctor@deactivated.test.local',
      role: 'DOCTOR',
      isActive: true,
    });
    const admin = await createUserInDb({
      name: 'Deactivated Admin',
      email: 'admin@deactivated.test.local',
      role: 'ADMIN',
      isActive: true,
    });

    const doctorToken = jwt.sign(
      { sub: doctor.id, id: doctor.id, role: 'DOCTOR' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const adminToken = jwt.sign(
      { sub: admin.id, id: admin.id, role: 'ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    await db.query('UPDATE users SET is_active = FALSE WHERE id = ANY($1)', [
      [doctor.id, admin.id],
    ]);

    const doctorHandlerSpy = jest.fn();
    const adminHandlerSpy = jest.fn();

    const guardedApp = express();
    guardedApp.get(
      '/guarded/doctor',
      authenticate,
      requireRole('DOCTOR', 'ADMIN'),
      (req, res) => {
        doctorHandlerSpy(req.user);
        res.json({ ok: true });
      }
    );
    guardedApp.get(
      '/guarded/admin',
      authenticate,
      requireRole('ADMIN'),
      (req, res) => {
        adminHandlerSpy(req.user);
        res.json({ ok: true });
      }
    );

    const doctorRes = await request(guardedApp)
      .get('/guarded/doctor')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(doctorRes.status).toBe(403);
    expect(doctorRes.body).toEqual({
      error: {
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Account is deactivated',
      },
    });
    expect(doctorHandlerSpy).not.toHaveBeenCalled();

    const adminRes = await request(guardedApp)
      .get('/guarded/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(adminRes.status).toBe(403);
    expect(adminRes.body).toEqual({
      error: {
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Account is deactivated',
      },
    });
    expect(adminHandlerSpy).not.toHaveBeenCalled();
  });

  it('restores login and /api/auth/me access when a deactivated user is reactivated', async () => {
    const user = await createUserInDb({
      name: 'Reactivated Patient',
      email: 'patient@deactivated.test.local',
      role: 'PATIENT',
      isActive: true,
    });

    const initialLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: TEST_PASSWORD,
      })
      .expect(200);

    const existingToken = initialLogin.body.token;

    await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [user.id]);

    await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: TEST_PASSWORD,
      })
      .expect(403);

    await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${existingToken}`)
      .expect(403);

    await db.query('UPDATE users SET is_active = TRUE WHERE id = $1', [user.id]);

    const reactivatedLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient@deactivated.test.local',
        password: TEST_PASSWORD,
      });

    expect(reactivatedLogin.status).toBe(200);
    expect(typeof reactivatedLogin.body.token).toBe('string');
    expect(reactivatedLogin.body.user.id).toBe(user.id);

    const reactivatedMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reactivatedLogin.body.token}`);

    expect(reactivatedMe.status).toBe(200);
    expect(reactivatedMe.body.user.id).toBe(user.id);
    expect(reactivatedMe.body.user).not.toHaveProperty('password_hash');
  });

  it('returns 401 INVALID_TOKEN when the JWT user no longer exists in PostgreSQL', async () => {
    const user = await createUserInDb({
      name: 'Deleted Patient',
      email: 'patient@deactivated.test.local',
      role: 'PATIENT',
      isActive: true,
    });

    const token = jwt.sign(
      { sub: user.id, id: user.id, role: 'PATIENT' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    await db.query('DELETE FROM users WHERE id = $1', [user.id]);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token',
      },
    });
  });
});
