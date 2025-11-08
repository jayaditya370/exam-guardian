const ExamSession = require('../models/ExamSession');

// @desc    Get active alerts for a session
// @route   GET /api/alerts/:sessionId
// @access  Private (Admin)
exports.getSessionAlerts = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Get unacknowledged alerts
    const activeAlerts = session.alerts.filter(alert => !alert.acknowledged);

    res.status(200).json({
      success: true,
      count: activeAlerts.length,
      data: activeAlerts
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Acknowledge an alert
// @route   PUT /api/alerts/:sessionId/:alertId
// @access  Private (Admin)
exports.acknowledgeAlert = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Find and update the alert
    const alert = session.alerts.id(req.params.alertId);
    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    alert.acknowledged = true;
    await session.save();

    res.status(200).json({
      success: true,
      data: alert
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get alerts summary for a session
// @route   GET /api/alerts/summary/:sessionId
// @access  Private (Admin)
exports.getAlertsSummary = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Aggregate alerts data
    const alerts = session.alerts;
    const summary = {
      total: alerts.length,
      unacknowledged: alerts.filter(a => !a.acknowledged).length,
      byType: {
        video: alerts.filter(a => a.type === 'video').length,
        typing: alerts.filter(a => a.type === 'typing').length,
        plagiarism: alerts.filter(a => a.type === 'plagiarism').length
      },
      bySeverity: {
        high: alerts.filter(a => a.severity === 'high').length,
        medium: alerts.filter(a => a.severity === 'medium').length,
        low: alerts.filter(a => a.severity === 'low').length
      },
      timeline: alerts.map(a => ({
        timestamp: a.timestamp,
        type: a.type,
        severity: a.severity,
        message: a.message,
        acknowledged: a.acknowledged
      }))
    };

    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};