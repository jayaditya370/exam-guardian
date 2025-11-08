const typingMonitoringService = require('../services/typingMonitoring');
const ExamSession = require('../models/ExamSession');

// @desc    Log typing event
// @route   POST /api/typing/log
// @access  Private (Student)
exports.logTypingEvent = async (req, res) => {
  try {
    const { sessionId, event } = req.body;

    if (!sessionId || !event) {
      return res.status(400).json({
        success: false,
        message: 'Please provide sessionId and event data'
      });
    }

    // Verify session belongs to student
    const session = await ExamSession.findById(sessionId);
    if (!session || session.student.toString() !== req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this session'
      });
    }

    // Process typing event
    const analysis = await typingMonitoringService.logTypingEvent(sessionId, event);

    res.status(200).json({
      success: true,
      data: analysis
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get typing metrics summary for a session
// @route   GET /api/typing/summary/:sessionId
// @access  Private (Admin)
exports.getTypingMetrics = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Aggregate typing metrics
    const metrics = session.typingMetrics;
    const summary = {
      totalEvents: metrics.length,
      averageSpeed: metrics.reduce((sum, m) => sum + m.averageSpeed, 0) / metrics.length,
      anomalies: {
        total: metrics.filter(m => m.anomalyType !== 'normal').length,
        copyPaste: metrics.filter(m => m.anomalyType === 'copy_paste').length,
        speedSpike: metrics.filter(m => m.anomalyType === 'speed_spike').length
      },
      timeline: metrics.map(m => ({
        timestamp: m.timestamp,
        speed: m.averageSpeed,
        anomalyType: m.anomalyType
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