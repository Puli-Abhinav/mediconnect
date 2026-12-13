const notificationsDb = require('../db/notifications');
const { auditSafely } = require('../utils/audit');
const {
  MAX_PG_INT,
  sendValidationError,
  parsePositiveInt,
  parsePaginationParams,
} = require('../utils/validation');

/**
 * Handle GET /api/notifications (authenticated) returning paginated notifications and unreadCount (FR-20).
 */
async function listNotifications(req, res, next) {
  try {
    const { page, limit, details } = parsePaginationParams(req.query);
    if (details.length > 0) {
      return sendValidationError(res, details);
    }

    const result = await notificationsDb.listNotificationsForUser({
      userId: req.user.id,
      page,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Handle PATCH /api/notifications/:id/read (authenticated owner) (FR-20).
 */
async function markAsRead(req, res, next) {
  try {
    const notificationId = parsePositiveInt(req.params.id, MAX_PG_INT);
    if (!notificationId) {
      return sendValidationError(res, [
        { field: 'id', message: 'Notification id must be a positive integer' },
      ]);
    }

    const notification = await notificationsDb.findNotificationById(notificationId);
    if (!notification) {
      return res.status(404).json({
        error: {
          code: 'NOTIFICATION_NOT_FOUND',
          message: 'Notification not found',
        },
      });
    }

    if (notification.userId !== req.user.id) {
      await auditSafely({
        userId: req.user.id,
        action: 'ACCESS_DENIED',
        resourceType: 'NOTIFICATION',
        resourceId: notificationId,
        outcome: 'DENIED',
      });
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
    }

    await notificationsDb.markNotificationAsRead(notificationId);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotifications,
  markAsRead,
};
