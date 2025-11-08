const express = require('express');
const {
  startSession,
  endSession,
  getCurrentSession,
  getExamSessions,
  updateSessionStatus
} = require('../controllers/sessions');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

// Student routes
router.post('/', authorize('student'), startSession);
router.get('/current', authorize('student'), getCurrentSession);
router.put('/:id/end', authorize('student'), endSession);

// Instructor route: list all active sessions
router.get('/active', authorize('instructor'), require('../controllers/sessions').getActiveSessions);

// Admin routes
router.get('/exam/:examId', authorize('admin'), getExamSessions);
router.put('/:id/status', authorize('admin'), updateSessionStatus);

module.exports = router;