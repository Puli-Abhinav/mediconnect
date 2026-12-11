const notificationsDb = require('../db/notifications');

/**
 * Create a notification without failing the caller if persistence throws.
 * Logs only the notification type — never message contents or sensitive payloads.
 *
 * @param {{ userId: number, type: string, message: string }} payload
 */
async function notifySafely(payload) {
  try {
    await notificationsDb.createNotification(payload);
  } catch {
    console.error('Notification creation failed for type:', payload && payload.type);
  }
}

module.exports = {
  notifySafely,
};
