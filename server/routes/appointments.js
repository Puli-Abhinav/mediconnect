const express = require('express');
const {
  createAppointment,
  listMyAppointments,
  cancelAppointment,
  completeAppointment,
} = require('../controllers/appointmentController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, requireRole('PATIENT'), createAppointment);
router.get('/my', authenticate, requireRole('PATIENT', 'DOCTOR'), listMyAppointments);
router.patch('/:id/cancel', authenticate, requireRole('PATIENT'), cancelAppointment);
router.patch('/:id/complete', authenticate, requireRole('DOCTOR'), completeAppointment);

module.exports = router;
