const db = require('./index');

const DOCTOR_ROLE = 'DOCTOR';

function formatDoctor(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role,
    departmentId: row.department_id,
    departmentName: row.department_name,
    qualification: row.qualification,
    experienceYears: row.experience_years,
    createdAt: row.created_at,
  };
}

function escapeLikePattern(value) {
  return value.replace(/[!%_]/g, '!$&');
}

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
  const client = await db.pool.connect();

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

    return formatDoctor({
      ...doctor,
      name: user.name,
      email: user.email,
      role: user.role,
      department_name: department.name,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Search and filter active doctors with deterministic ordering and pagination.
 *
 * @param {{
 *   search?: string,
 *   departmentId?: number | null,
 *   page: number,
 *   limit: number,
 * }} params
 */
async function listDoctors({ search, departmentId, page, limit }) {
  const conditions = ['u.is_active = TRUE'];
  const params = [];

  if (search) {
    params.push(`%${escapeLikePattern(search)}%`);
    conditions.push(`u.name ILIKE $${params.length} ESCAPE '!'`);
  }

  if (departmentId !== undefined && departmentId !== null) {
    params.push(departmentId);
    conditions.push(`d.department_id = $${params.length}`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM doctors d
    INNER JOIN users u ON u.id = d.user_id
    INNER JOIN departments dept ON dept.id = d.department_id
    ${whereClause}
  `;

  const offset = (page - 1) * limit;
  const dataParams = [...params, limit, offset];
  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;

  const dataSql = `
    SELECT
      d.id,
      d.user_id,
      u.name,
      u.email,
      u.role,
      d.department_id,
      dept.name AS department_name,
      d.qualification,
      d.experience_years,
      d.created_at
    FROM doctors d
    INNER JOIN users u ON u.id = d.user_id
    INNER JOIN departments dept ON dept.id = d.department_id
    ${whereClause}
    ORDER BY u.name ASC, d.id ASC
    LIMIT ${limitPlaceholder}
    OFFSET ${offsetPlaceholder}
  `;

  const [countResult, dataResult] = await Promise.all([
    db.query(countSql, params),
    db.query(dataSql, dataParams),
  ]);

  const total = countResult.rows[0].total;
  const totalPages = Math.ceil(total / limit);

  return {
    doctors: dataResult.rows.map(formatDoctor),
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

module.exports = {
  createDoctorWithUser,
  listDoctors,
};
