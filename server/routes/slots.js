const express = require('express');
const { getDoctorSlots } = require('../controllers/slotController');
const { authenticate } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });

router.get('/', authenticate, getDoctorSlots);

module.exports = router;
