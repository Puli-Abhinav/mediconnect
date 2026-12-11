const express = require('express');
const {
  createRecord,
  listMyRecords,
  getRecordById,
} = require('../controllers/recordController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, requireRole('DOCTOR'), createRecord);
router.get('/my', authenticate, requireRole('PATIENT'), listMyRecords);
router.get('/:id', authenticate, getRecordById);

module.exports = router;
