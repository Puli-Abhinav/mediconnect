const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const db = require('./index');
const { HOSPITAL_TIMEZONE } = require('../utils/slots');

dayjs.extend(utc);
dayjs.extend(timezone);

const APPOINTMENT_STATUSES = ['BOOKED', 'COMPLETED', 'CANCELLED'];

function getLast7DaysIst() {
  const todayIst = dayjs().tz(HOSPITAL_TIMEZONE).startOf('day');
  const dates = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    dates.push(todayIst.subtract(offset, 'day').format('YYYY-MM-DD'));
  }
  return dates;
}

/**
 * Compute aggregate dashboard statistics for administrators (FR-21 & FR-22).
 * Count only active users (is_active = TRUE) consistently for both patients and doctors.
 */
async function getAdminStats() {
  const last7Days = getLast7DaysIst();
  const startDate = last7Days[0];
  const endDate = last7Days[last7Days.length - 1];

  const [totalsResult, statusResult, departmentResult, dailyResult] = await Promise.all([
    db.query(
      `SELECT
         (SELECT COUNT(*)::int FROM users WHERE role = 'PATIENT' AND is_active = TRUE) AS patients,
         (SELECT COUNT(*)::int
          FROM doctors d
          INNER JOIN users u ON u.id = d.user_id
          WHERE u.is_active = TRUE) AS doctors`
    ),
    db.query(
      `SELECT status, COUNT(*)::int AS count
       FROM appointments
       GROUP BY status`
    ),
    db.query(
      `SELECT
         dept.id AS department_id,
         dept.name AS department_name,
         COUNT(a.id)::int AS count
       FROM departments dept
       LEFT JOIN doctors d ON d.department_id = dept.id
       LEFT JOIN appointments a ON a.doctor_id = d.id
       GROUP BY dept.id, dept.name
       ORDER BY dept.name ASC`
    ),
    db.query(
      `SELECT
         TO_CHAR(appointment_date, 'YYYY-MM-DD') AS date,
         COUNT(*)::int AS count
       FROM appointments
       WHERE appointment_date >= $1::date
         AND appointment_date <= $2::date
       GROUP BY appointment_date
       ORDER BY appointment_date ASC`,
      [startDate, endDate]
    ),
  ]);

  const totalsRow = totalsResult.rows[0] || { patients: 0, doctors: 0 };

  const appointmentsByStatus = {};
  for (const status of APPOINTMENT_STATUSES) {
    appointmentsByStatus[status] = 0;
  }
  for (const row of statusResult.rows) {
    if (Object.prototype.hasOwnProperty.call(appointmentsByStatus, row.status)) {
      appointmentsByStatus[row.status] = row.count;
    }
  }

  const appointmentsByDepartment = departmentResult.rows.map((row) => ({
    departmentId: row.department_id,
    departmentName: row.department_name,
    count: row.count,
  }));

  const countsByDate = new Map(dailyResult.rows.map((row) => [row.date, row.count]));
  const appointmentsLast7Days = last7Days.map((date) => ({
    date,
    count: countsByDate.get(date) || 0,
  }));

  return {
    totals: {
      patients: totalsRow.patients,
      doctors: totalsRow.doctors,
    },
    appointmentsByStatus,
    appointmentsByDepartment,
    appointmentsLast7Days,
  };
}

module.exports = {
  getAdminStats,
};
