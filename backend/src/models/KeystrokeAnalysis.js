const mongoose = require('mongoose');

const keystrokeEventSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
  },
  type: {
    type: String,
    enum: ['keypress', 'paste_attempt', 'copy_cut_attempt', 'paste'],
    required: true
  },
  key: String, // For keypress events
  ctrlKey: Boolean,
  contentLength: Number, // For paste attempts
  metadata: mongoose.Schema.Types.Mixed
});

const keystrokeAnalysisSchema = new mongoose.Schema({
  sessionId: {
    type: mongoose.Schema.ObjectId,
    ref: 'ExamSession',
    required: true
  },
  studentId: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  events: [keystrokeEventSchema],
  analysisResults: {
    typingSpeed: Number, // Average WPM
    pausePatterns: [{
      duration: Number,
      frequency: Number
    }],
    suspiciousPatterns: [{
      pattern: String,
      timestamp: Date,
      description: String
    }]
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for efficient queries
keystrokeAnalysisSchema.index({ sessionId: 1, createdAt: 1 });

module.exports = mongoose.model('KeystrokeAnalysis', keystrokeAnalysisSchema);