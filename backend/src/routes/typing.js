const express = require('express');
const {
  logTypingEvent,
  getTypingMetrics
} = require('../controllers/typing');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

router.post('/log', authorize('student'), logTypingEvent);
router.get('/summary/:sessionId', authorize('admin'), getTypingMetrics);

module.exports = router;