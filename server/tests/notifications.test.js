const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const app = require('../app');
const db = require('../db');
const notificationsDb = require('../db/notifications');
const { HOSPITAL_TIMEZONE } = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const TEST_PASSWORD = 'Password123!';
const SEEDED_DEPARTMENTS = ['Cardiology', 'Dermatology', 'Orthopedics'];
const TEST_DEPARTMENT_NAME = 'FR19_20 Notifications Test Dept';

const TEST_USERS = {
  patient1: { name: 'FR19 Patient One', email: 'patient1@notifications.test.local', role: 'PATIENT' },
  patient2: { name: 'FR19 Patient Two', email: 'patient2@notifications.test.local', role: 'PATIENT' },
  doctor1: { name: 'Dr. FR19 One', email: 'doctor1@notifications.test.local', role: 'DOCTOR' },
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

describe('FR-19 & FR-20: Notifications API (/api/notifications)', () => {
  let patient1;
  let patient2;
  let doctor1;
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
         VALUES ($1, $2)
         RETURNING id`,
        [TEST_DEPARTMENT_NAME, 'Test department for FR-19 and FR-20']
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
    const docUser1 = byEmail.get(TEST_USERS.doctor1.email);

    const docRes = await db.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ($1, $2, 'MD Cardiology', 9)
       RETURNING id, user_id`,
      [docUser1.id, departmentId]
    );
    doctor1 = { ...docRes.rows[0], user: docUser1 };

    patient1Token = signToken(patient1);
    patient2Token = signToken(patient2);
    doctor1Token = signToken(docUser1);
  });

  beforeEach(async () => {
    await db.query(
      `DELETE FROM notifications WHERE user_id = ANY($1)`,
      [[patient1.id, patient2.id, doctor1.user.id]]
    );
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

  it('creates APPOINTMENT_BOOKED notifications for both patient and doctor without leaking appointment reason', async () => {
    const date = futureDateIst(5);
    const secretReason = 'CONFIDENTIAL_REASON_CHEST_TIGHTNESS';

    await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({
        doctorId: doctor1.id,
        date,
        timeSlot: '10:00',
        reason: secretReason,
      })
      .expect(201);

    const [patientNotifsRes, doctorNotifsRes] = await Promise.all([
      request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${patient1Token}`),
      request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${doctor1Token}`),
    ]);

    expect(patientNotifsRes.status).toBe(200);
    expect(patientNotifsRes.body.notifications).toHaveLength(1);
    expect(patientNotifsRes.body.notifications[0].type).toBe('APPOINTMENT_BOOKED');
    expect(patientNotifsRes.body.notifications[0].message).toContain(date);
    expect(patientNotifsRes.body.notifications[0].message).toContain('10:00');
    expect(patientNotifsRes.body.notifications[0].message).toContain(TEST_USERS.doctor1.name);
    expect(patientNotifsRes.body.notifications[0].message).not.toContain(secretReason);

    expect(doctorNotifsRes.status).toBe(200);
    expect(doctorNotifsRes.body.notifications).toHaveLength(1);
    expect(doctorNotifsRes.body.notifications[0].type).toBe('APPOINTMENT_BOOKED');
    expect(doctorNotifsRes.body.notifications[0].message).toContain(date);
    expect(doctorNotifsRes.body.notifications[0].message).toContain('10:00');
    expect(doctorNotifsRes.body.notifications[0].message).toContain(TEST_USERS.patient1.name);
    expect(doctorNotifsRes.body.notifications[0].message).not.toContain(secretReason);
  });

  it('notifies doctor on cancellation, patient on completion, and patient on record added without leaking notes or prescription', async () => {
    const date = futureDateIst(6);
    const secretNotes = 'SECRET_CLINICAL_NOTES_XYZ';
    const secretPrescription = 'SECRET_RX_AMOXICILLIN_500';

    const apptToCancel = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({
        doctorId: doctor1.id,
        date,
        timeSlot: '10:30',
      })
      .expect(201);

    await request(app)
      .patch(`/api/appointments/${apptToCancel.body.appointment.id}/cancel`)
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(200);

    const apptToComplete = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({
        doctorId: doctor1.id,
        date,
        timeSlot: '11:00',
      })
      .expect(201);

    await request(app)
      .patch(`/api/appointments/${apptToComplete.body.appointment.id}/complete`)
      .set('Authorization', `Bearer ${doctor1Token}`)
      .expect(200);

    await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${doctor1Token}`)
      .send({
        appointmentId: apptToComplete.body.appointment.id,
        notes: secretNotes,
        prescription: secretPrescription,
      })
      .expect(201);

    const doctorNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${doctor1Token}`)
      .expect(200);

    const cancelNotif = doctorNotifs.body.notifications.find(
      (n) => n.type === 'APPOINTMENT_CANCELLED'
    );
    expect(cancelNotif).toBeDefined();
    expect(cancelNotif.message).toContain(date);
    expect(cancelNotif.message).toContain('10:30');
    expect(cancelNotif.message).toContain(TEST_USERS.patient1.name);

    const patientNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(200);

    const completedNotif = patientNotifs.body.notifications.find(
      (n) => n.type === 'APPOINTMENT_COMPLETED'
    );
    expect(completedNotif).toBeDefined();
    expect(completedNotif.message).toContain(date);
    expect(completedNotif.message).toContain('11:00');
    expect(completedNotif.message).toContain(TEST_USERS.doctor1.name);

    const recordNotif = patientNotifs.body.notifications.find(
      (n) => n.type === 'RECORD_ADDED'
    );
    expect(recordNotif).toBeDefined();
    expect(recordNotif.message).toContain(date);
    expect(recordNotif.message).toContain('11:00');
    expect(recordNotif.message).toContain(TEST_USERS.doctor1.name);

    const serialized = JSON.stringify(patientNotifs.body);
    expect(serialized).not.toContain(secretNotes);
    expect(serialized).not.toContain(secretPrescription);
  });

  it('returns only own notifications with total unreadCount across pages and supports marking read (204)', async () => {
    const date = futureDateIst(7);

    // Create 3 notifications for patient1 via 3 bookings, and 1 for patient2.
    for (const slot of ['10:00', '10:30', '11:00']) {
      await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({ doctorId: doctor1.id, date, timeSlot: slot })
        .expect(201);
    }
    await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patient2Token}`)
      .send({ doctorId: doctor1.id, date, timeSlot: '11:30' })
      .expect(201);

    const page1Res = await request(app)
      .get('/api/notifications?page=1&limit=2')
      .set('Authorization', `Bearer ${patient1Token}`);

    expect(page1Res.status).toBe(200);
    expect(page1Res.body.unreadCount).toBe(3);
    expect(page1Res.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
    expect(page1Res.body.notifications).toHaveLength(2);
    expect(JSON.stringify(page1Res.body)).not.toContain(TEST_USERS.patient2.name);

    const targetNotifId = page1Res.body.notifications[0].id;

    const markReadRes = await request(app)
      .patch(`/api/notifications/${targetNotifId}/read`)
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(markReadRes.status).toBe(204);

    // Marking an already-read notification again succeeds cleanly.
    const markAgainRes = await request(app)
      .patch(`/api/notifications/${targetNotifId}/read`)
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(markAgainRes.status).toBe(204);

    const afterReadRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(afterReadRes.status).toBe(200);
    expect(afterReadRes.body.unreadCount).toBe(2);
  });

  it('enforces auth and ownership on notification endpoints (403, 404, 400, 401)', async () => {
    const date = futureDateIst(8);

    await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patient1Token}`)
      .send({ doctorId: doctor1.id, date, timeSlot: '12:00' })
      .expect(201);

    const p1List = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${patient1Token}`)
      .expect(200);
    const p1NotifId = p1List.body.notifications[0].id;

    const otherUserRes = await request(app)
      .patch(`/api/notifications/${p1NotifId}/read`)
      .set('Authorization', `Bearer ${patient2Token}`);
    expect(otherUserRes.status).toBe(403);
    expect(otherUserRes.body.error.code).toBe('FORBIDDEN');

    const missingRes = await request(app)
      .patch('/api/notifications/999999999/read')
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe('NOTIFICATION_NOT_FOUND');

    const badIdRes = await request(app)
      .patch('/api/notifications/not-an-id/read')
      .set('Authorization', `Bearer ${patient1Token}`);
    expect(badIdRes.status).toBe(400);
    expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');

    const unauthList = await request(app).get('/api/notifications');
    expect(unauthList.status).toBe(401);

    const unauthPatch = await request(app).patch(`/api/notifications/${p1NotifId}/read`);
    expect(unauthPatch.status).toBe(401);
  });

  it('still completes booking (201) if notification creation throws', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const notifSpy = jest
      .spyOn(notificationsDb, 'createNotification')
      .mockRejectedValue(new Error('Simulated notification DB failure'));

    try {
      const res = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${patient1Token}`)
        .send({
          doctorId: doctor1.id,
          date: futureDateIst(9),
          timeSlot: '14:00',
        });

      expect(res.status).toBe(201);
      expect(res.body.appointment.status).toBe('BOOKED');
      expect(notifSpy).toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalledWith(
        'Notification creation failed for type:',
        'APPOINTMENT_BOOKED'
      );
    } finally {
      notifSpy.mockRestore();
      consoleSpy.mockRestore();
    }
  });
});
