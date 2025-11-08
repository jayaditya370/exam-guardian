const express = require('express');
const { getReports } = require('../controllers/answers');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// GET /api/reports?studentId=...&questionId=...&sessionId=...
router.get('/', protect, authorize('instructor', 'admin'), getReports);

module.exports = router;
