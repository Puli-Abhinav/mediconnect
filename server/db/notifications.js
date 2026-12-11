const db = require('./index');

function formatNotification(row) {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

/**
 * Insert a new notification for a user using parameterized SQL.
 *
 * @param {{ userId: number, type: string, message: string }} params
 */
async function createNotification({ userId, type, message }) {
  const result = await db.query(
    `INSERT INTO notifications (user_id, type, message)
     VALUES ($1, $2, $3)
     RETURNING id, user_id, type, message, is_read, created_at`,
    [userId, type, message]
  );

  return formatNotification(result.rows[0]);
}

/**
 * List paginated notifications for a user ordered newest first, plus total unread count.
 *
 * @param {{ userId: number, page: number, limit: number }} params
 */
async function listNotificationsForUser({ userId, page, limit }) {
  const offset = (page - 1) * limit;

  const [countResult, unreadResult, dataResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM notifications
       WHERE user_id = $1`,
      [userId]
    ),
    db.query(
      `SELECT COUNT(*)::int AS unread_count
       FROM notifications
       WHERE user_id = $1
         AND is_read = FALSE`,
      [userId]
    ),
    db.query(
      `SELECT id, user_id, type, message, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2
       OFFSET $3`,
      [userId, limit, offset]
    ),
  ]);

  const total = countResult.rows[0].total;
  const unreadCount = unreadResult.rows[0].unread_count;

  return {
    notifications: dataResult.rows.map(formatNotification),
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Fetch a notification by id including user_id for ownership verification.
 *
 * @param {number} id
 */
async function findNotificationById(id) {
  const result = await db.query(
    `SELECT id, user_id, type, message, is_read, created_at
     FROM notifications
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...formatNotification(row),
    userId: row.user_id,
  };
}

/**
 * Mark a notification as read (idempotent).
 *
 * @param {number} id
 */
async function markNotificationAsRead(id) {
  await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1`,
    [id]
  );
}

module.exports = {
  createNotification,
  listNotificationsForUser,
  findNotificationById,
  markNotificationAsRead,
};
