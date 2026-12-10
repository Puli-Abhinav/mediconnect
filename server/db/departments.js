const db = require('./index');

function formatDepartment(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
  };
}

/**
 * Retrieve all departments ordered alphabetically by name.
 *
 * @returns {Promise<Array<{ id: number, name: string, description: string | null, createdAt: Date }>>}
 */
async function listDepartments() {
  const result = await db.query(
    `SELECT id, name, description, created_at
     FROM departments
     ORDER BY name ASC`
  );

  return result.rows.map(formatDepartment);
}

/**
 * Find a single department by its primary key id.
 *
 * @param {number} id
 * @returns {Promise<{ id: number, name: string, description: string | null, createdAt: Date } | null>}
 */
async function findDepartmentById(id) {
  const result = await db.query(
    `SELECT id, name, description, created_at
     FROM departments
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return formatDepartment(result.rows[0]);
}

/**
 * Find a department matching name case-insensitively, optionally excluding one id.
 *
 * @param {string} name
 * @param {number | null} [excludeId=null]
 * @returns {Promise<{ id: number, name: string, description: string | null, createdAt: Date } | null>}
 */
async function findDepartmentByNameInsensitive(name, excludeId = null) {
  const params = [name];
  let queryText = `
    SELECT id, name, description, created_at
    FROM departments
    WHERE LOWER(name) = LOWER($1)
  `;

  if (excludeId !== null) {
    params.push(excludeId);
    queryText += ` AND id <> $2`;
  }

  queryText += ' LIMIT 1';

  const result = await db.query(queryText, params);
  if (result.rows.length === 0) {
    return null;
  }

  return formatDepartment(result.rows[0]);
}

/**
 * Insert a new department using parameterized SQL.
 *
 * @param {{ name: string, description: string | null }} params
 * @returns {Promise<{ id: number, name: string, description: string | null, createdAt: Date }>}
 */
async function createDepartment({ name, description }) {
  const result = await db.query(
    `INSERT INTO departments (name, description)
     VALUES ($1, $2)
     RETURNING id, name, description, created_at`,
    [name, description]
  );

  return formatDepartment(result.rows[0]);
}

/**
 * Update an existing department with provided partial fields using parameterized SQL.
 *
 * @param {number} id
 * @param {{ name?: string, description?: string | null }} updates
 * @returns {Promise<{ id: number, name: string, description: string | null, createdAt: Date } | null>}
 */
async function updateDepartment(id, { name, description }) {
  const setClauses = [];
  const values = [];

  if (name !== undefined) {
    values.push(name);
    setClauses.push(`name = $${values.length}`);
  }

  if (description !== undefined) {
    values.push(description);
    setClauses.push(`description = $${values.length}`);
  }

  if (setClauses.length === 0) {
    return findDepartmentById(id);
  }

  values.push(id);
  const result = await db.query(
    `UPDATE departments
     SET ${setClauses.join(', ')}
     WHERE id = $${values.length}
     RETURNING id, name, description, created_at`,
    values
  );

  if (result.rows.length === 0) {
    return null;
  }

  return formatDepartment(result.rows[0]);
}

module.exports = {
  listDepartments,
  findDepartmentById,
  findDepartmentByNameInsensitive,
  createDepartment,
  updateDepartment,
};
