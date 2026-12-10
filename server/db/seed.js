const bcrypt = require('bcryptjs');
const { pool } = require('./index');

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'DemoPass@123';
const SALT_ROUNDS = 10;

const ADMIN_USER = {
  name: 'Meera Nair',
  email: 'admin@mediconnect.demo',
  role: 'ADMIN',
};

const DEPARTMENTS = [
  {
    name: 'Cardiology',
    description: 'Diagnosis and treatment of heart and cardiovascular conditions.',
  },
  {
    name: 'Dermatology',
    description: 'Medical and clinical care for skin, hair, and nail disorders.',
  },
  {
    name: 'Orthopedics',
    description: 'Specialized care for bones, joints, ligaments, and musculoskeletal injuries.',
  },
];

const DOCTORS = [
  {
    name: 'Dr. Vikram Rao',
    email: 'dr.rao@mediconnect.demo',
    department: 'Cardiology',
    qualification: 'MD, DM Cardiology',
    experienceYears: 12,
  },
  {
    name: 'Dr. Ananya Iyer',
    email: 'dr.iyer@mediconnect.demo',
    department: 'Cardiology',
    qualification: 'MBBS, DNB Cardiology',
    experienceYears: 9,
  },
  {
    name: 'Dr. Kabir Mehta',
    email: 'dr.mehta@mediconnect.demo',
    department: 'Dermatology',
    qualification: 'MD Dermatology',
    experienceYears: 8,
  },
  {
    name: 'Dr. Priya Verma',
    email: 'dr.verma@mediconnect.demo',
    department: 'Dermatology',
    qualification: 'MBBS, DDVL',
    experienceYears: 6,
  },
  {
    name: 'Dr. Arjun Kulkarni',
    email: 'dr.kulkarni@mediconnect.demo',
    department: 'Orthopedics',
    qualification: 'MS Orthopedics',
    experienceYears: 14,
  },
];

const PATIENTS = [
  { name: 'Asha Patel', email: 'asha@mediconnect.demo' },
  { name: 'Rohan Sharma', email: 'rohan@mediconnect.demo' },
  { name: 'Sneha Reddy', email: 'sneha@mediconnect.demo' },
  { name: 'Karthik Menon', email: 'karthik@mediconnect.demo' },
  { name: 'Neha Gupta', email: 'neha@mediconnect.demo' },
  { name: 'Siddharth Joshi', email: 'siddharth@mediconnect.demo' },
  { name: 'Divya Krishnan', email: 'divya@mediconnect.demo' },
  { name: 'Amitabh Bose', email: 'amitabh@mediconnect.demo' },
  { name: 'Pooja Deshmukh', email: 'pooja@mediconnect.demo' },
  { name: 'Varun Malhotra', email: 'varun@mediconnect.demo' },
];

const SAMPLE_APPOINTMENTS = [
  {
    patientEmail: 'asha@mediconnect.demo',
    doctorEmail: 'dr.rao@mediconnect.demo',
    dayOffset: -10,
    timeSlot: '10:00',
    status: 'COMPLETED',
    reason: 'Routine blood pressure and ECG follow-up',
  },
  {
    patientEmail: 'rohan@mediconnect.demo',
    doctorEmail: 'dr.iyer@mediconnect.demo',
    dayOffset: -7,
    timeSlot: '11:30',
    status: 'COMPLETED',
    reason: 'Annual cardiac wellness screening',
  },
  {
    patientEmail: 'sneha@mediconnect.demo',
    doctorEmail: 'dr.mehta@mediconnect.demo',
    dayOffset: -5,
    timeSlot: '14:00',
    status: 'COMPLETED',
    reason: 'Persistent seasonal skin rash evaluation',
  },
  {
    patientEmail: 'karthik@mediconnect.demo',
    doctorEmail: 'dr.kulkarni@mediconnect.demo',
    dayOffset: -2,
    timeSlot: '15:30',
    status: 'COMPLETED',
    reason: 'Post-sprain knee mobility assessment',
  },
  {
    patientEmail: 'neha@mediconnect.demo',
    doctorEmail: 'dr.rao@mediconnect.demo',
    dayOffset: 2,
    timeSlot: '10:30',
    status: 'BOOKED',
    reason: 'Mild palpitations consultation',
  },
  {
    patientEmail: 'siddharth@mediconnect.demo',
    doctorEmail: 'dr.verma@mediconnect.demo',
    dayOffset: 3,
    timeSlot: '12:00',
    status: 'BOOKED',
    reason: 'Dermatology allergy patch check',
  },
  {
    patientEmail: 'divya@mediconnect.demo',
    doctorEmail: 'dr.kulkarni@mediconnect.demo',
    dayOffset: 4,
    timeSlot: '14:30',
    status: 'BOOKED',
    reason: 'Lower back stiffness checkup',
  },
  {
    patientEmail: 'amitabh@mediconnect.demo',
    doctorEmail: 'dr.iyer@mediconnect.demo',
    dayOffset: 5,
    timeSlot: '16:00',
    status: 'BOOKED',
    reason: 'Cholesterol management review',
  },
];

function formatDateWithOffset(dayOffset) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + dayOffset);
  return date.toISOString().slice(0, 10);
}

async function ensureUser(client, { name, email, passwordHash, role }) {
  const insertResult = await client.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [name, email, passwordHash, role]
  );

  if (insertResult.rows.length > 0) {
    return { id: insertResult.rows[0].id, inserted: true };
  }

  const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
  return { id: existing.rows[0].id, inserted: false };
}

async function ensureDepartment(client, { name, description }) {
  const insertResult = await client.query(
    `INSERT INTO departments (name, description)
     VALUES ($1, $2)
     ON CONFLICT (name) DO NOTHING
     RETURNING id`,
    [name, description]
  );

  if (insertResult.rows.length > 0) {
    return { id: insertResult.rows[0].id, inserted: true };
  }

  const existing = await client.query('SELECT id FROM departments WHERE name = $1', [name]);
  return { id: existing.rows[0].id, inserted: false };
}

async function ensureDoctorProfile(client, { userId, departmentId, qualification, experienceYears }) {
  const insertResult = await client.query(
    `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO NOTHING
     RETURNING id`,
    [userId, departmentId, qualification, experienceYears]
  );

  if (insertResult.rows.length > 0) {
    return { id: insertResult.rows[0].id, inserted: true };
  }

  const existing = await client.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
  return { id: existing.rows[0].id, inserted: false };
}

async function ensureAppointment(client, { patientId, doctorId, appointmentDate, timeSlot, reason, status }) {
  const existing = await client.query(
    `SELECT id
     FROM appointments
     WHERE patient_id = $1
       AND doctor_id = $2
       AND time_slot = $3
       AND status = $4
     LIMIT 1`,
    [patientId, doctorId, timeSlot, status]
  );

  if (existing.rows.length > 0) {
    return { id: existing.rows[0].id, inserted: false };
  }

  const insertResult = await client.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, reason, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (doctor_id, appointment_date, time_slot) WHERE status <> 'CANCELLED' DO NOTHING
     RETURNING id`,
    [patientId, doctorId, appointmentDate, timeSlot, reason, status]
  );

  if (insertResult.rows.length > 0) {
    return { id: insertResult.rows[0].id, inserted: true };
  }

  return { id: null, inserted: false };
}

async function seed() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS);
  let client;

  const summary = {
    adminsInserted: 0,
    departmentsInserted: 0,
    doctorsInserted: 0,
    patientsInserted: 0,
    appointmentsInserted: 0,
  };

  try {
    client = await pool.connect();
    await client.query('BEGIN');

    // 1. Seed initial Admin (FR-3)
    const adminResult = await ensureUser(client, {
      name: ADMIN_USER.name,
      email: ADMIN_USER.email,
      passwordHash,
      role: ADMIN_USER.role,
    });
    if (adminResult.inserted) summary.adminsInserted += 1;

    // 2. Seed Departments
    const departmentIds = new Map();
    for (const dept of DEPARTMENTS) {
      const result = await ensureDepartment(client, dept);
      departmentIds.set(dept.name, result.id);
      if (result.inserted) summary.departmentsInserted += 1;
    }

    // 3. Seed Doctors (users + doctors profile 1:1)
    const doctorIdsByEmail = new Map();
    for (const doc of DOCTORS) {
      const userResult = await ensureUser(client, {
        name: doc.name,
        email: doc.email,
        passwordHash,
        role: 'DOCTOR',
      });

      const doctorResult = await ensureDoctorProfile(client, {
        userId: userResult.id,
        departmentId: departmentIds.get(doc.department),
        qualification: doc.qualification,
        experienceYears: doc.experienceYears,
      });

      doctorIdsByEmail.set(doc.email, doctorResult.id);
      if (userResult.inserted || doctorResult.inserted) {
        summary.doctorsInserted += 1;
      }
    }

    // 4. Seed Patients
    const patientIdsByEmail = new Map();
    for (const patient of PATIENTS) {
      const userResult = await ensureUser(client, {
        name: patient.name,
        email: patient.email,
        passwordHash,
        role: 'PATIENT',
      });
      patientIdsByEmail.set(patient.email, userResult.id);
      if (userResult.inserted) summary.patientsInserted += 1;
    }

    // 5. Seed Sample Appointments
    for (const appt of SAMPLE_APPOINTMENTS) {
      const patientId = patientIdsByEmail.get(appt.patientEmail);
      const doctorId = doctorIdsByEmail.get(appt.doctorEmail);
      const appointmentDate = formatDateWithOffset(appt.dayOffset);

      const apptResult = await ensureAppointment(client, {
        patientId,
        doctorId,
        appointmentDate,
        timeSlot: appt.timeSlot,
        reason: appt.reason,
        status: appt.status,
      });

      if (apptResult.inserted) summary.appointmentsInserted += 1;
    }

    await client.query('COMMIT');

    const countsResult = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE role = 'ADMIN') AS admins,
        (SELECT COUNT(*)::int FROM departments) AS departments,
        (SELECT COUNT(*)::int FROM doctors) AS doctors,
        (SELECT COUNT(*)::int FROM users WHERE role = 'PATIENT') AS patients,
        (SELECT COUNT(*)::int FROM appointments) AS appointments
    `);

    const totals = countsResult.rows[0];

    console.log('\nMediConnect Seed Summary:');
    console.table([
      { Entity: 'Admins', Inserted: summary.adminsInserted, TotalInDB: totals.admins },
      { Entity: 'Departments', Inserted: summary.departmentsInserted, TotalInDB: totals.departments },
      { Entity: 'Doctors', Inserted: summary.doctorsInserted, TotalInDB: totals.doctors },
      { Entity: 'Patients', Inserted: summary.patientsInserted, TotalInDB: totals.patients },
      { Entity: 'Appointments', Inserted: summary.appointmentsInserted, TotalInDB: totals.appointments },
    ]);

    console.log('Demo Credentials (shared demo password for all seeded accounts):');
    console.log(`  Password : ${DEMO_PASSWORD}`);
    console.log(`  Admin    : ${ADMIN_USER.email}`);
    console.log(`  Doctors  : ${DOCTORS.map((d) => d.email).join(', ')}`);
    console.log(`  Patients : ${PATIENTS.map((p) => p.email).join(', ')}`);
  } catch (err) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Database seeding failed:', err.message);
    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

seed();
