const db = require('./index');

const APPOINTMENT_SELECT = `
  SELECT
    a.id,
    a.patient_id,
    pat_u.name AS patient_name,
    a.doctor_id,
    doc_u.name AS doctor_name,
    d.user_id AS doctor_user_id,
    d.department_id,
    dept.name AS department_name,
    TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
    a.time_slot,
    a.reason,
    a.status,
    a.created_at
  FROM appointments a
  INNER JOIN doctors d ON d.id = a.doctor_id
  INNER JOIN users doc_u ON doc_u.id = d.user_id
  INNER JOIN users pat_u ON pat_u.id = a.patient_id
  INNER JOIN departments dept ON dept.id = d.department_id
`;

function formatAppointment(row) {
  return {
    id: row.id,
    patientId: row.patient_id,
    patientName: row.patient_name,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    date: row.appointment_date,
    timeSlot: row.time_slot,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
  };
}

/**
 * Fetch a single appointment with joined patient, doctor, and department info.
 * Also returns doctorUserId for ownership verification on doctor actions.
 *
 * @param {number} id
 */
async function findAppointmentById(id) {
  const result = await db.query(
    `${APPOINTMENT_SELECT}
     WHERE a.id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    appointment: formatAppointment(row),
    doctorUserId: row.doctor_user_id,
  };
}

/**
 * Insert a new BOOKED appointment and return the joined appointment object.
 *
 * @param {{
 *   patientId: number,
 *   doctorId: number,
 *   date: string,
 *   timeSlot: string,
 *   reason: string | null,
 * }} params
 */
async function createAppointment({ patientId, doctorId, date, timeSlot, reason }) {
  const insertResult = await db.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, reason, status)
     VALUES ($1, $2, $3::date, $4, $5, 'BOOKED')
     RETURNING id`,
    [patientId, doctorId, date, timeSlot, reason]
  );

  const created = await findAppointmentById(insertResult.rows[0].id);
  return created.appointment;
}

/**
 * List paginated appointments scoped to a PATIENT or DOCTOR, optionally filtered by status.
 *
 * @param {{
 *   userId: number,
 *   role: 'PATIENT' | 'DOCTOR',
 *   status?: string | null,
 *   page: number,
 *   limit: number,
 * }} params
 */
async function listAppointmentsForUser({ userId, role, status, page, limit }) {
  const params = [userId];
  const conditions = [
    role === 'DOCTOR' ? 'd.user_id = $1' : 'a.patient_id = $1',
  ];

  if (status) {
    params.push(status);
    conditions.push(`a.status = $${params.length}`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM appointments a
    INNER JOIN doctors d ON d.id = a.doctor_id
    ${whereClause}
  `;

  const offset = (page - 1) * limit;
  const dataParams = [...params, limit, offset];
  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;

  const dataSql = `
    ${APPOINTMENT_SELECT}
    ${whereClause}
    ORDER BY a.appointment_date DESC, a.time_slot ASC, a.id DESC
    LIMIT ${limitPlaceholder}
    OFFSET ${offsetPlaceholder}
  `;

  const [countResult, dataResult] = await Promise.all([
    db.query(countSql, params),
    db.query(dataSql, dataParams),
  ]);

  const total = countResult.rows[0].total;
  const totalPages = Math.ceil(total / limit);

  return {
    appointments: dataResult.rows.map(formatAppointment),
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Atomically transition a BOOKED appointment to CANCELLED or COMPLETED.
 * Returns null if the row is not currently in BOOKED status.
 *
 * @param {number} id
 * @param {'CANCELLED' | 'COMPLETED'} nextStatus
 */
async function transitionBookedAppointment(id, nextStatus) {
  const updateResult = await db.query(
    `UPDATE appointments
     SET status = $2
     WHERE id = $1
       AND status = 'BOOKED'
     RETURNING id`,
    [id, nextStatus]
  );

  if (updateResult.rows.length === 0) {
    return null;
  }

  const updated = await findAppointmentById(id);
  return updated ? updated.appointment : null;
}

module.exports = {
  findAppointmentById,
  createAppointment,
  listAppointmentsForUser,
  transitionBookedAppointment,
};
