const adminStatsDb = require('../db/adminStats');
const auditDb = require('../db/audit');
const {
  sendValidationError,
  parsePaginationParams,
} = require('../utils/validation');

const VALID_ACTIONS = new Set(auditDb.AUDIT_ACTIONS);
const VALID_OUTCOMES = new Set(auditDb.AUDIT_OUTCOMES);

/**
 * Handle GET /api/admin/stats (ADMIN only) (FR-21, FR-22).
 */
async function getStats(req, res, next) {
  try {
    const stats = await adminStatsDb.getAdminStats();
    return res.status(200).json(stats);
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle GET /api/admin/audit-logs (ADMIN only) with pagination and optional filters (FR-24).
 */
async function getAuditLogs(req, res, next) {
  try {
    const { page, limit, details } = parsePaginationParams(req.query);

    let action = null;
    if (req.query.action !== undefined) {
      if (typeof req.query.action !== 'string') {
        details.push({
          field: 'action',
          message: `action must be one of ${auditDb.AUDIT_ACTIONS.join(', ')}`,
        });
      } else {
        const trimmed = req.query.action.trim();
        if (!VALID_ACTIONS.has(trimmed)) {
          details.push({
            field: 'action',
            message: `action must be one of ${auditDb.AUDIT_ACTIONS.join(', ')}`,
          });
        } else {
          action = trimmed;
        }
      }
    }

    let outcome = null;
    if (req.query.outcome !== undefined) {
      if (typeof req.query.outcome !== 'string') {
        details.push({
          field: 'outcome',
          message: `outcome must be one of ${auditDb.AUDIT_OUTCOMES.join(', ')}`,
        });
      } else {
        const trimmed = req.query.outcome.trim();
        if (!VALID_OUTCOMES.has(trimmed)) {
          details.push({
            field: 'outcome',
            message: `outcome must be one of ${auditDb.AUDIT_OUTCOMES.join(', ')}`,
          });
        } else {
          outcome = trimmed;
        }
      }
    }

    if (details.length > 0) {
      return sendValidationError(res, details);
    }

    const result = await auditDb.listAuditLogs({
      action,
      outcome,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStats,
  getAuditLogs,
};
