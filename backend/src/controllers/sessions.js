const ExamSession = require('../models/ExamSession');

// @desc    Start a new exam session
// @route   POST /api/sessions
// @access  Private (Student)
exports.startSession = async (req, res) => {
  try {
    const { examId } = req.body;

    // Check if there's already an active session
    const activeSession = await ExamSession.findOne({
      student: req.user.id,
      status: 'active'
    });

    if (activeSession) {
      return res.status(400).json({
        success: false,
        message: 'You already have an active exam session'
      });
    }

    // Create new session
    const session = await ExamSession.create({
      student: req.user.id,
      examId
    });

    res.status(201).json({
      success: true,
      data: session
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    End an exam session
// @route   PUT /api/sessions/:id/end
// @access  Private (Student)
exports.endSession = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.id);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Verify session belongs to student
    if (session.student.toString() !== req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to end this session'
      });
    }

    session.status = 'submitted';
    session.endTime = Date.now();
    await session.save();

    res.status(200).json({
      success: true,
      data: session
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get current session
// @route   GET /api/sessions/current
// @access  Private (Student)
exports.getCurrentSession = async (req, res) => {
  try {
    const session = await ExamSession.findOne({
      student: req.user.id,
      status: 'active'
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'No active session found'
      });
    }

    res.status(200).json({
      success: true,
      data: session
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get all sessions for an exam (Admin only)
// @route   GET /api/sessions/exam/:examId
// @access  Private (Admin)
exports.getExamSessions = async (req, res) => {
  try {
    const sessions = await ExamSession.find({
      examId: req.params.examId
    }).populate('student', 'username email');

    res.status(200).json({
      success: true,
      count: sessions.length,
      data: sessions
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Get all active sessions (Instructor)
// @route   GET /api/sessions/active
// @access  Private (Instructor)
exports.getActiveSessions = async (req, res) => {
  try {
    const sessions = await ExamSession.find({ status: 'active' }).populate('student', 'username email');

    res.status(200).json({
      success: true,
      count: sessions.length,
      data: sessions
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

// @desc    Update session status
// @route   PUT /api/sessions/:id/status
// @access  Private (Admin)
exports.updateSessionStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const session = await ExamSession.findById(req.params.id);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    session.status = status;
    await session.save();

    res.status(200).json({
      success: true,
      data: session
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};