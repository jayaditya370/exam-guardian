const { generateDashboardSummary } = require('../services/openAiService');
const Alert = require('../models/Alert');
const Answer = require('../models/Answer');
const ExamSession = require('../models/ExamSession');
const KeystrokeAnalysis = require('../models/KeystrokeAnalysis');
const logger = require('../utils/logger');

const getDashboardSummary = async (req, res) => {
  try {
    const sessions = await ExamSession.find({ status: 'active' })
      .populate('student')
      .lean();

    const summaries = await Promise.all(sessions.map(async (session) => {
      // Gather all data for this session
      const [
        answers,
        keystrokeData,
        alerts
      ] = await Promise.all([
        Answer.find({ sessionId: session._id }).lean(),
        KeystrokeAnalysis.find({ sessionId: session._id })
          .sort({ timestamp: -1 })
          .limit(1)
          .lean(),
        Alert.find({ sessionId: session._id }).lean()
      ]);

      const sessionData = {
        session,
        answers,
        keystrokeData: keystrokeData[0] || null,
        alerts
      };

      // Generate AI summary
      const summary = await generateDashboardSummary(sessionData);
      return summary;
    }));

    res.json({
      success: true,
      summaries
    });

  } catch (error) {
    logger.error('Error generating dashboard summaries:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate dashboard summaries'
    });
  }
};

module.exports = {
  getDashboardSummary
};