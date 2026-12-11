const express = require('express');
const { getStats, getAuditLogs } = require('../controllers/adminController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/stats', getStats);
router.get('/audit-logs', getAuditLogs);

module.exports = router;
