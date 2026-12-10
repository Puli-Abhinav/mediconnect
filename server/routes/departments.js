const express = require('express');
const {
  listDepartments,
  createDepartment,
  updateDepartment,
} = require('../controllers/departmentController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, listDepartments);
router.post('/', authenticate, requireRole('ADMIN'), createDepartment);
router.patch('/:id', authenticate, requireRole('ADMIN'), updateDepartment);

module.exports = router;
