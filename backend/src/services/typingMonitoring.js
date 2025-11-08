const ExamSession = require('../models/ExamSession');

class TypingMonitoringService {
  constructor() {
    this.typingHistory = new Map(); // Store typing history by session
    this.SPEED_WINDOW = 5000; // 5 seconds window for speed calculation
    this.ANOMALY_THRESHOLD = 2; // Standard deviations for anomaly detection
  }

  async logTypingEvent(sessionId, event) {
    try {
      // Initialize session history if not exists
      if (!this.typingHistory.has(sessionId)) {
        this.typingHistory.set(sessionId, []);
      }

      const sessionHistory = this.typingHistory.get(sessionId);
      sessionHistory.push({
        timestamp: new Date(),
        ...event
      });

      // Keep only recent history
      const cutoffTime = new Date(Date.now() - this.SPEED_WINDOW);
      while (sessionHistory.length > 0 && sessionHistory[0].timestamp < cutoffTime) {
        sessionHistory.shift();
      }

      // Analyze typing patterns
      const analysis = this.analyzeTypingPattern(sessionHistory);
      
      // Update session if anomalies detected
      if (analysis.anomaly) {
        await this.updateSessionWithTypingMetrics(sessionId, analysis);
      }

      return analysis;

    } catch (error) {
      console.error('Error logging typing event:', error);
      throw error;
    }
  }

  analyzeTypingPattern(history) {
    // Calculate typing speed
    const charCount = history.reduce((sum, event) => {
      if (event.type === 'keypress') {
        return sum + (event.key.length || 1);
      }
      return sum;
    }, 0);

    const timeSpan = (history[history.length - 1].timestamp - history[0].timestamp) / 1000; // in seconds
    const speed = charCount / (timeSpan || 1); // chars per second

    // Detect copy-paste events
    const copyPasteEvents = history.filter(event => 
      event.type === 'paste' || 
      (event.type === 'keypress' && event.ctrlKey && (event.key === 'v' || event.key === 'V'))
    );

    // Detect speed spikes
    const speeds = this.calculateSpeedWindows(history);
    const avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    const stdDev = this.calculateStandardDeviation(speeds, avgSpeed);
    
    const speedSpikes = speeds.some(s => Math.abs(s - avgSpeed) > this.ANOMALY_THRESHOLD * stdDev);

    // Determine if there's an anomaly
    const anomaly = copyPasteEvents.length > 0 || speedSpikes;
    const anomalyType = copyPasteEvents.length > 0 ? 'copy_paste' :
                       speedSpikes ? 'speed_spike' : 'normal';

    return {
      timestamp: new Date(),
      averageSpeed: speed,
      anomaly,
      anomalyType,
      details: {
        copyPasteCount: copyPasteEvents.length,
        speedSpikes: speedSpikes,
        standardDeviation: stdDev
      }
    };
  }

  calculateSpeedWindows(history) {
    const speeds = [];
    const windowSize = 1000; // 1 second windows

    for (let i = 0; i < history.length - 1; i++) {
      const windowEnd = history[i].timestamp.getTime() + windowSize;
      const windowEvents = history.filter(e => 
        e.timestamp >= history[i].timestamp && 
        e.timestamp.getTime() <= windowEnd
      );

      if (windowEvents.length > 1) {
        const chars = windowEvents.reduce((sum, event) => {
          if (event.type === 'keypress') {
            return sum + (event.key.length || 1);
          }
          return sum;
        }, 0);

        const timeSpan = (windowEvents[windowEvents.length - 1].timestamp - windowEvents[0].timestamp) / 1000;
        speeds.push(chars / (timeSpan || 1));
      }
    }

    return speeds;
  }

  calculateStandardDeviation(values, mean) {
    if (values.length < 2) return 0;
    const squareDiffs = values.map(value => Math.pow(value - mean, 2));
    const variance = squareDiffs.reduce((a, b) => a + b, 0) / (values.length - 1);
    return Math.sqrt(variance);
  }

  async updateSessionWithTypingMetrics(sessionId, analysis) {
    try {
      const session = await ExamSession.findById(sessionId);
      
      if (!session) {
        throw new Error('Session not found');
      }

      // Add typing metric
      session.typingMetrics.push({
        timestamp: analysis.timestamp,
        averageSpeed: analysis.averageSpeed,
        anomalyType: analysis.anomalyType,
        details: analysis.details
      });

      // Add alert for serious anomalies
      if (analysis.anomaly) {
        session.alerts.push({
          type: 'typing',
          severity: analysis.anomalyType === 'copy_paste' ? 'high' : 'medium',
          message: `Typing anomaly detected: ${analysis.anomalyType}`,
          timestamp: new Date()
        });
      }

      await session.save();

    } catch (error) {
      console.error('Error updating session with typing metrics:', error);
      throw error;
    }
  }
}

module.exports = new TypingMonitoringService();