const express = require('express');
const { createDoctor } = require('../controllers/doctorController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, requireRole('ADMIN'), createDoctor);

module.exports = router;
