const auditDb = require('../db/audit');

/**
 * Record an audit log entry without letting persistence failures break the main request.
 * Logs only the action name on failure — never sensitive payloads or request bodies.
 *
 * @param {{
 *   userId: number | null,
 *   action: string,
 *   resourceType?: string | null,
 *   resourceId?: string | number | null,
 *   outcome: string,
 * }} entry
 */
async function auditSafely(entry) {
  try {
    await auditDb.createAuditEntry(entry);
  } catch {
    console.error('Audit log creation failed for action:', entry && entry.action);
  }
}

module.exports = {
  auditSafely,
};
