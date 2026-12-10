const db = require('./index');

const PATIENT_ROLE = 'PATIENT';

/**
 * Insert a new patient user record using parameterized SQL.
 * Role is always enforced server-side as 'PATIENT'.
 *
 * @param {{ name: string, email: string, passwordHash: string }} params
 * @returns {Promise<{ id: number, name: string, email: string, role: string, createdAt: Date }>}
 */
async function createPatientUser({ name, email, passwordHash }) {
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at`,
    [name, email, passwordHash, PATIENT_ROLE]
  );

  const row = result.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

module.exports = {
  createPatientUser,
};
