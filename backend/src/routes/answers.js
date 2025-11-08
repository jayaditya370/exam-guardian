const express = require('express');
const rateLimit = require('express-rate-limit');
const { submitAnswer, getReports } = require('../controllers/answers');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Apply protection for submission — students must be authenticated
router.post('/', protect, rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // limit to 30 submissions per minute per IP/user
  standardHeaders: true,
  legacyHeaders: false
}), submitAnswer);

// Reports: require admin in other routes; keep protect here and allow role checks in controller/middleware
router.get('/reports', protect, getReports);

module.exports = router;
