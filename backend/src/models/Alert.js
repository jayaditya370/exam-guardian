const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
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
  type: {
    type: String,
    enum: ['multiple_faces', 'no_face', 'phone_detected', 'looking_away', 'high_plagiarism', 'suspicious_behavior'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high'],
    required: true
  },
  message: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
  },
  evidence: {
    imageData: String, // Base64 image if available
    metadata: mongoose.Schema.Types.Mixed
  },
  resolved: {
    type: Boolean,
    default: false
  },
  resolution: {
    resolvedBy: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    resolvedAt: Date,
    notes: String
  }
});

// Indexes for efficient querying
alertSchema.index({ sessionId: 1, timestamp: 1 });
alertSchema.index({ studentId: 1, type: 1 });
alertSchema.index({ resolved: 1 });

module.exports = mongoose.model('Alert', alertSchema);