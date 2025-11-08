const mongoose = require('mongoose');
const videoMonitoringService = require('../services/videoMonitoring');
const ExamSession = require('../models/ExamSession');

// Helper function to determine face direction
const determineFaceDirection = (box, imageWidth) => {
  const centerX = box.x + box.w/2;
  if (centerX < imageWidth/3) return 'Left';
  if (centerX > 2*imageWidth/3) return 'Right';
  return 'Forward';
};

// @desc    Process video frame for face verification during login
// @route   POST /api/video/verify
// @access  Public
exports.verifyFace = async (req, res) => {
  try {
    const { frame } = req.body;

    if (!frame) {
      return res.status(400).json({
        success: false,
        message: 'Please provide frame data'
      });
    }

    // Convert base64 to buffer
    const imageBuffer = Buffer.from(frame.replace(/^data:image\/\w+;base64,/, ''), 'base64');

    // Process frame for verification only
    const result = await videoMonitoringService.analyzeFrame(imageBuffer, 'verification');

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

// @desc    Process video frame
// @route   POST /api/video/stream
// @access  Private (Student)
exports.processVideoFrame = async (req, res) => {
  try {
    const { sessionId, frame } = req.body;

    if (!sessionId || !frame) {
      return res.status(400).json({
        success: false,
        message: 'Please provide sessionId and frame data'
      });
    }

    // Resolve sessionId: it can be a Mongo ObjectId (session _id) or an
    // examId slug. Prefer direct _id lookup when sessionId looks like an
    // ObjectId; otherwise find the active session for this student by examId.
    let session = null;
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      session = await ExamSession.findById(sessionId);
    } else {
      // find active session for this student and examId
      session = await ExamSession.findOne({ examId: sessionId, student: req.user.id, status: 'active' });
    }

    if (!session || session.student.toString() !== req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this session'
      });
    }

    // Convert base64 to buffer
    const imageBuffer = Buffer.from(frame.replace(/^data:image\/\w+;base64,/, ''), 'base64');

    // Process frame (pass the canonical session _id so service can include it
    // in returned data if needed; note the service no longer persists flags).
    const result = await videoMonitoringService.analyzeFrame(imageBuffer, session._id.toString());

    // If the service returned computed flags, persist them here on the
    // resolved session document (controller has user context so this is safe).
    const computedFlags = result.flags || [];
    if (computedFlags.length > 0) {
      const persons = result.detections ? result.detections.filter(d => d.label === 'person') : [];

      for (const f of computedFlags) {
        session.videoFlags.push({
          type: f.type,
          confidence: f.confidence || (result.detections && result.detections.length ? Math.max(...result.detections.map(d => d.confidence)) : undefined),
          imageData: result.annotated_image_base64,
          description: f.description || result.cheat_status,
          metadata: {
            faceCount: persons.length,
            faceDirection: persons.length === 1 ? determineFaceDirection(persons[0].box, imageBuffer.width) : 'unknown',
            deviceDetected: !!result.phone_detected,
            rawDetections: result.detections || []
          },
          timestamp: new Date()
        });
      }

      // Mark session flagged if there are serious violations
      const seriousViolations = computedFlags.filter(f => f.type === 'multiple_faces' || f.type === 'phone_detected' || (f.type === 'no_face' && f.confidence > 0.8));
      if (seriousViolations.length > 0) {
        session.status = 'flagged';
        session.alerts.push({
          type: 'video',
          severity: 'high',
          message: `Serious violation detected: ${seriousViolations[0].description}`
        });
      }

      await session.save();
    }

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

// @desc    Get video monitoring summary for a session
// @route   GET /api/video/summary/:sessionId
// @access  Private (Admin)
exports.getVideoSummary = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found'
      });
    }

    // Aggregate video flags
    const summary = {
      totalFlags: session.videoFlags.length,
      flagTypes: {
        multiple_faces: session.videoFlags.filter(f => f.type === 'multiple_faces').length,
        no_face: session.videoFlags.filter(f => f.type === 'no_face').length,
        phone_detected: session.videoFlags.filter(f => f.type === 'phone_detected').length,
        looking_away: session.videoFlags.filter(f => f.type === 'looking_away').length
      },
      severeViolations: session.videoFlags.filter(f => 
        f.type === 'phone_detected' || 
        f.type === 'multiple_faces'
      ).length,
      timeline: session.videoFlags.map(flag => ({
        timestamp: flag.timestamp,
        type: flag.type,
        confidence: flag.confidence,
        description: flag.description,
        metadata: flag.metadata,
        hasEvidence: !!flag.imageData,
        type: flag.type,
        description: flag.description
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