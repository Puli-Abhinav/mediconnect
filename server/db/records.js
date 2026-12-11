const db = require('./index');

/**
 * Insert a medical record for an appointment using parameterized SQL.
 *
 * @param {{ appointmentId: number, notes: string, prescription: string }} params
 */
async function createRecord({ appointmentId, notes, prescription }) {
  const result = await db.query(
    `INSERT INTO medical_records (appointment_id, notes, prescription)
     VALUES ($1, $2, $3)
     RETURNING id, appointment_id, notes, prescription, created_at`,
    [appointmentId, notes, prescription]
  );

  const row = result.rows[0];
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    notes: row.notes,
    prescription: row.prescription,
    createdAt: row.created_at,
  };
}

/**
 * List paginated medical records belonging to a specific patient ordered newest first.
 *
 * @param {{ patientId: number, page: number, limit: number }} params
 */
async function listRecordsForPatient({ patientId, page, limit }) {
  const offset = (page - 1) * limit;

  const [countResult, dataResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM medical_records mr
       INNER JOIN appointments a ON a.id = mr.appointment_id
       WHERE a.patient_id = $1`,
      [patientId]
    ),
    db.query(
      `SELECT
         mr.id,
         mr.appointment_id,
         mr.notes,
         mr.prescription,
         mr.created_at,
         TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
         a.time_slot,
         doc_u.name AS doctor_name,
         dept.name AS department_name
       FROM medical_records mr
       INNER JOIN appointments a ON a.id = mr.appointment_id
       INNER JOIN doctors d ON d.id = a.doctor_id
       INNER JOIN users doc_u ON doc_u.id = d.user_id
       INNER JOIN departments dept ON dept.id = d.department_id
       WHERE a.patient_id = $1
       ORDER BY mr.created_at DESC, mr.id DESC
       LIMIT $2
       OFFSET $3`,
      [patientId, limit, offset]
    ),
  ]);

  const total = countResult.rows[0].total;

  return {
    records: dataResult.rows.map((row) => ({
      id: row.id,
      appointmentId: row.appointment_id,
      notes: row.notes,
      prescription: row.prescription,
      date: row.appointment_date,
      timeSlot: row.time_slot,
      doctorName: row.doctor_name,
      departmentName: row.department_name,
      createdAt: row.created_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Fetch a single medical record with printable prescription fields and ownership user IDs.
 * Never selects emails or password hashes.
 *
 * @param {number} id
 */
async function findRecordById(id) {
  const result = await db.query(
    `SELECT
       mr.id,
       mr.appointment_id,
       mr.notes,
       mr.prescription,
       mr.created_at,
       a.patient_id,
       pat_u.name AS patient_name,
       d.user_id AS doctor_user_id,
       doc_u.name AS doctor_name,
       dept.name AS department_name,
       TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
       a.time_slot
     FROM medical_records mr
     INNER JOIN appointments a ON a.id = mr.appointment_id
     INNER JOIN users pat_u ON pat_u.id = a.patient_id
     INNER JOIN doctors d ON d.id = a.doctor_id
     INNER JOIN users doc_u ON doc_u.id = d.user_id
     INNER JOIN departments dept ON dept.id = d.department_id
     WHERE mr.id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    record: {
      id: row.id,
      appointmentId: row.appointment_id,
      notes: row.notes,
      prescription: row.prescription,
      patientName: row.patient_name,
      doctorName: row.doctor_name,
      departmentName: row.department_name,
      date: row.appointment_date,
      timeSlot: row.time_slot,
      createdAt: row.created_at,
    },
    patientId: row.patient_id,
    doctorUserId: row.doctor_user_id,
  };
}

module.exports = {
  createRecord,
  listRecordsForPatient,
  findRecordById,
};
