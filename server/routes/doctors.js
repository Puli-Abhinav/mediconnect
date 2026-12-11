const express = require('express');
const { createDoctor, listDoctors } = require('../controllers/doctorController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, listDoctors);
router.post('/', authenticate, requireRole('ADMIN'), createDoctor);

module.exports = router;
