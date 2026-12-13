const jwt = require('jsonwebtoken');
const usersDb = require('../db/users');
const { auditSafely } = require('../utils/audit');

function sendInvalidToken(res) {
  return res.status(401).json({
    error: {
      code: 'INVALID_TOKEN',
      message: 'Invalid or expired token',
    },
  });
}

/**
 * Verify the Bearer JWT, confirm the user exists and is active in PostgreSQL,
 * and attach req.user = { id, name, email, role, isActive }.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.get('Authorization');
    if (!authHeader) {
      return sendInvalidToken(res);
    }

    const parts = authHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
      return sendInvalidToken(res);
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not configured');
    }

    let payload;
    try {
      payload = jwt.verify(parts[1], jwtSecret, { algorithms: ['HS256'] });
    } catch (err) {
      if (
        err instanceof jwt.JsonWebTokenError ||
        err instanceof jwt.TokenExpiredError ||
        err instanceof jwt.NotBeforeError
      ) {
        return sendInvalidToken(res);
      }
      throw err;
    }

    const userId = Number(payload && (payload.id ?? payload.sub));
    if (!Number.isInteger(userId) || userId <= 0) {
      return sendInvalidToken(res);
    }

    const user = await usersDb.findUserById(userId);
    if (!user) {
      return sendInvalidToken(res);
    }

    if (user.isActive !== true) {
      return res.status(403).json({
        error: {
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Account is deactivated',
        },
      });
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: true,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

function sendForbidden(res) {
  return res.status(403).json({
    error: {
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action',
    },
  });
}

/**
 * Restrict route access to users whose role is in allowedRoles.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (
      !req.user ||
      req.user.isActive === false ||
      !req.user.role ||
      !allowedRoles.includes(req.user.role)
    ) {
      if (req.user && req.user.id && req.app) {
        const resourcePath = (req.originalUrl || req.path || '').split('?')[0] || null;
        return auditSafely({
          userId: req.user.id,
          action: 'ACCESS_DENIED',
          resourceType: 'ROUTE',
          resourceId: resourcePath,
          outcome: 'DENIED',
        }).then(() => sendForbidden(res));
      }
      return sendForbidden(res);
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
