const express = require('express');
const {
  checkPlagiarism,
  getPlagiarismSummary
} = require('../controllers/plagiarism');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

router.post('/check', authorize('student'), checkPlagiarism);
router.get('/summary/:sessionId', authorize('admin'), getPlagiarismSummary);

module.exports = router;