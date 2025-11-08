const express = require('express');
const {
  getSessionAlerts,
  acknowledgeAlert,
  getAlertsSummary
} = require('../controllers/alerts');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);
router.use(authorize('admin')); // All alert routes are admin-only

router.get('/:sessionId', getSessionAlerts);
router.put('/:sessionId/:alertId', acknowledgeAlert);
router.get('/summary/:sessionId', getAlertsSummary);

module.exports = router;