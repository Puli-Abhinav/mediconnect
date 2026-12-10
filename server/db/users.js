const db = require('./index');

const PATIENT_ROLE = 'PATIENT';

function formatPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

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

  return formatPublicUser(result.rows[0]);
}

/**
 * Fetch a user by normalized email, including password_hash and is_active for authentication.
 *
 * @param {string} email
 * @returns {Promise<{ id: number, name: string, email: string, passwordHash: string, role: string, isActive: boolean, createdAt: Date } | null>}
 */
async function findUserByEmail(email) {
  const result = await db.query(
    `SELECT id, name, email, password_hash, role, is_active, created_at
     FROM users
     WHERE email = $1`,
    [email]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...formatPublicUser(row),
    passwordHash: row.password_hash,
    isActive: row.is_active,
  };
}

/**
 * Fetch a user by id without password_hash for JWT verification and profile retrieval.
 *
 * @param {number} id
 * @returns {Promise<{ id: number, name: string, email: string, role: string, isActive: boolean, createdAt: Date } | null>}
 */
async function findUserById(id) {
  const result = await db.query(
    `SELECT id, name, email, role, is_active, created_at
     FROM users
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...formatPublicUser(row),
    isActive: row.is_active,
  };
}

module.exports = {
  createPatientUser,
  findUserByEmail,
  findUserById,
};
