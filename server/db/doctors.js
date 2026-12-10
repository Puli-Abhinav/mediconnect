const { pool } = require('./index');

const DOCTOR_ROLE = 'DOCTOR';

/**
 * Create a DOCTOR user row and linked doctors profile row in a single database transaction.
 * Rolls back both inserts if any step fails.
 *
 * @param {{
 *   name: string,
 *   email: string,
 *   passwordHash: string,
 *   departmentId: number,
 *   qualification: string,
 *   experienceYears?: number | null,
 * }} params
 */
async function createDoctorWithUser({
  name,
  email,
  passwordHash,
  departmentId,
  qualification,
  experienceYears,
}) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const deptResult = await client.query(
      'SELECT id, name FROM departments WHERE id = $1',
      [departmentId]
    );

    if (deptResult.rows.length === 0) {
      const err = new Error('Department not found');
      err.appCode = 'DEPARTMENT_NOT_FOUND';
      throw err;
    }

    const department = deptResult.rows[0];

    const userResult = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [name, email, passwordHash, DOCTOR_ROLE]
    );

    const user = userResult.rows[0];

    const doctorResult = await client.query(
      `INSERT INTO doctors (user_id, department_id, qualification, experience_years)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, department_id, qualification, experience_years, created_at`,
      [user.id, department.id, qualification, experienceYears ?? null]
    );

    const doctor = doctorResult.rows[0];

    await client.query('COMMIT');

    return {
      id: doctor.id,
      userId: doctor.user_id,
      name: user.name,
      email: user.email,
      role: user.role,
      departmentId: doctor.department_id,
      departmentName: department.name,
      qualification: doctor.qualification,
      experienceYears: doctor.experience_years,
      createdAt: doctor.created_at,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  createDoctorWithUser,
};
