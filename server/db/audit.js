const db = require('./index');

const AUDIT_ACTIONS = Object.freeze([
  'RECORD_CREATED',
  'RECORD_VIEWED',
  'APPOINTMENT_BOOKED',
  'APPOINTMENT_COMPLETED',
  'APPOINTMENT_CANCELLED',
  'DEPARTMENT_CREATED',
  'DEPARTMENT_UPDATED',
  'DOCTOR_CREATED',
  'ACCESS_DENIED',
]);

const AUDIT_OUTCOMES = Object.freeze(['SUCCESS', 'DENIED']);

/**
 * Append an immutable audit log entry using parameterized SQL (insert-only).
 *
 * @param {{
 *   userId: number | null,
 *   action: string,
 *   resourceType?: string | null,
 *   resourceId?: string | number | null,
 *   outcome: string,
 * }} params
 */
async function createAuditEntry({
  userId,
  action,
  resourceType = null,
  resourceId = null,
  outcome,
}) {
  const normalizedResourceId =
    resourceId !== undefined && resourceId !== null ? String(resourceId) : null;

  const result = await db.query(
    `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, outcome)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, action, resource_type, resource_id, outcome, created_at`,
    [userId ?? null, action, resourceType ?? null, normalizedResourceId, outcome]
  );

  return result.rows[0];
}

/**
 * List paginated audit log entries ordered newest first with optional action and outcome filters.
 *
 * @param {{
 *   action?: string | null,
 *   outcome?: string | null,
 *   page: number,
 *   limit: number,
 * }} params
 */
async function listAuditLogs({ action = null, outcome = null, page, limit }) {
  const params = [];
  const conditions = [];

  if (action) {
    params.push(action);
    conditions.push(`al.action = $${params.length}`);
  }

  if (outcome) {
    params.push(outcome);
    conditions.push(`al.outcome = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (page - 1) * limit;
  const dataParams = [...params, limit, offset];
  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;

  const [countResult, dataResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM audit_logs al
       ${whereClause}`,
      params
    ),
    db.query(
      `SELECT
         al.id,
         al.user_id,
         al.action,
         al.resource_type,
         al.resource_id,
         al.outcome,
         al.created_at,
         u.name AS user_name,
         u.role AS user_role
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ${whereClause}
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT ${limitPlaceholder}
       OFFSET ${offsetPlaceholder}`,
      dataParams
    ),
  ]);

  const total = countResult.rows[0].total;

  return {
    auditLogs: dataResult.rows.map((row) => ({
      id: row.id,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      outcome: row.outcome,
      createdAt: row.created_at,
      user:
        row.user_id === null
          ? null
          : {
              id: row.user_id,
              name: row.user_name,
              role: row.user_role,
            },
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports = {
  AUDIT_ACTIONS,
  AUDIT_OUTCOMES,
  createAuditEntry,
  listAuditLogs,
};
