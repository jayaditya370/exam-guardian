const logger = require('../utils/logger');
const WinstonService = require('../services/winstonService');
const Answer = require('../models/Answer');
const ExamSession = require('../models/ExamSession');

// Threshold in percent
const ALERT_THRESHOLD = 30;

exports.submitAnswer = async (req, res) => {
  try {
    const { studentId, questionId, answerText, sessionId } = req.body;

    if (!studentId || !questionId || !answerText) {
      return res.status(400).json({ success: false, message: 'Missing fields: studentId, questionId, answerText are required' });
    }

    // Rate limiting middleware should protect abuse — still validate length
    if (answerText.length > 10000) {
      return res.status(400).json({ success: false, message: 'answerText too long' });
    }

    // Call Winston AI service
    const result = await WinstonService.checkTextForPlagiarism(answerText);

    // Persist
    const answerDoc = new Answer({
      studentId,
      questionId,
      sessionId: sessionId || undefined,
      answerText,
      plagiarismScore: result.plagiarism_score,
      aiScore: result.ai_score,
      matchedSources: result.matched_sources
    });

    await answerDoc.save();

    // Also update session document (if provided) with quick summary
    if (sessionId) {
      try {
        const session = await ExamSession.findById(sessionId);
        if (session) {
          session.plagiarismChecks = session.plagiarismChecks || [];
          session.plagiarismChecks.push({
            timestamp: new Date(),
            content: answerText.substring(0, 200),
            similarity: result.plagiarism_score / 100,
            source: result.matched_sources && result.matched_sources.length ? result.matched_sources[0].url || result.matched_sources[0].excerpt : ''
          });

          if (result.plagiarism_score > ALERT_THRESHOLD) {
            session.alerts = session.alerts || [];
            session.alerts.push({
              type: 'plagiarism',
              severity: 'high',
              message: `High plagiarism (${result.plagiarism_score}%) detected for question ${questionId}`,
              timestamp: new Date()
            });
          }

          await session.save();
        }
      } catch (err) {
        logger.warn('Could not update session with plagiarism check: %s', err.message);
      }
    }

    // Emit socket event for frontend live list
    const io = req.app.get('io');
    const payload = {
      id: answerDoc._id,
      studentId,
      questionId,
      plagiarismScore: result.plagiarism_score,
      aiScore: result.ai_score,
      matchedSources: result.matched_sources,
      timestamp: answerDoc.createdAt
    };

    if (io) {
      io.emit('answer:created', payload);
      if (result.plagiarism_score > ALERT_THRESHOLD) {
        const alertMessage = `⚠️ High plagiarism detected for Student ${studentId} (Score: ${result.plagiarism_score}%)`;
        io.emit('plagiarism:alert', { studentId, score: result.plagiarism_score, message: alertMessage });
        logger.warn(alertMessage);
      }
    } else {
      logger.info('Socket.io not available to emit events');
    }

    return res.status(201).json({ success: true, data: payload });

  } catch (err) {
    logger.error('submitAnswer error: %s', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getReports = async (req, res) => {
  try {
    // Optional filters
    const { studentId, questionId, sessionId } = req.query;
    const q = {};
    if (studentId) q.studentId = studentId;
    if (questionId) q.questionId = questionId;
    if (sessionId) q.sessionId = sessionId;

    const results = await Answer.find(q).sort({ createdAt: -1 }).limit(1000).lean();
    res.status(200).json({ success: true, data: results });
  } catch (err) {
    logger.error('getReports error: %s', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};
