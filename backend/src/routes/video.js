const express = require('express');
const {
  processVideoFrame,
  getVideoSummary,
  verifyFace
} = require('../controllers/video');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Public routes (no auth required)
router.post('/verify', verifyFace);

// Protect all other routes
router.use(protect);

router.post('/stream', authorize('student'), processVideoFrame);
router.get('/summary/:sessionId', authorize('admin'), getVideoSummary);

module.exports = router;