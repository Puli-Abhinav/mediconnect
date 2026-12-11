const db = require('./index');

/**
 * Verify that a doctor exists and their linked user account is active.
 *
 * @param {number} doctorId
 * @returns {Promise<{ id: number } | null>}
 */
async function findActiveDoctorById(doctorId) {
  const result = await db.query(
    `SELECT d.id
     FROM doctors d
     INNER JOIN users u ON u.id = d.user_id
     WHERE d.id = $1
       AND u.is_active = TRUE`,
    [doctorId]
  );

  return result.rows[0] || null;
}

/**
 * Fetch taken slot strings (BOOKED or COMPLETED, i.e. status <> 'CANCELLED')
 * for a given doctor and calendar date using a single parameterized query.
 *
 * @param {number} doctorId
 * @param {string} date - YYYY-MM-DD
 * @returns {Promise<Set<string>>}
 */
async function getTakenSlotsForDoctorAndDate(doctorId, date) {
  const result = await db.query(
    `SELECT time_slot
     FROM appointments
     WHERE doctor_id = $1
       AND appointment_date = $2::date
       AND status <> 'CANCELLED'`,
    [doctorId, date]
  );

  return new Set(result.rows.map((row) => row.time_slot));
}

module.exports = {
  findActiveDoctorById,
  getTakenSlotsForDoctorAndDate,
};
