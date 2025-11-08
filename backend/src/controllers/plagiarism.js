const plagiarismDetectionService = require('../services/plagiarismDetection');
const ExamSession = require('../models/ExamSession');

// @desc    Check content for plagiarism
// @route   POST /api/plagiarism/check
// @access  Private (Student)
exports.checkPlagiarism = async (req, res) => {
  try {
    const { sessionId, content } = req.body;

    if (!sessionId || !content) {
      return res.status(400).json({
        success: false,
        message: 'Please provide sessionId and content'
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

    // Check for plagiarism
    const result = await plagiarismDetectionService.checkPlagiarism(sessionId, content);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get plagiarism check summary for a session
// @route   GET /api/plagiarism/summary/:sessionId
// @access  Private (Admin)
exports.getPlagiarismSummary = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Aggregate plagiarism checks
    const checks = session.plagiarismChecks;
    const summary = {
      totalChecks: checks.length,
      violationsFound: checks.filter(c => c.similarity > 0.8).length,
      averageSimilarity: checks.reduce((sum, c) => sum + c.similarity, 0) / checks.length,
      timeline: checks.map(c => ({
        timestamp: c.timestamp,
        similarity: c.similarity,
        source: c.source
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