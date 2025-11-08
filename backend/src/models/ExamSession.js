const mongoose = require('mongoose');

const examSessionSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  examId: {
    type: String,
    required: [true, 'Please provide an exam ID']
  },
  startTime: {
    type: Date,
    default: Date.now
  },
  endTime: {
    type: Date
  },
  status: {
    type: String,
    enum: ['active', 'submitted', 'flagged', 'completed'],
    default: 'active'
  },
  videoFlags: [{
    timestamp: {
      type: Date,
      default: Date.now,
      required: true
    },
    type: {
      type: String,
      enum: ['multiple_faces', 'no_face', 'phone_detected', 'looking_away'],
      required: true
    },
    confidence: Number,
    imageData: String, // Base64 encoded image for evidence
    description: String,
    metadata: {
      faceCount: Number,
      faceDirection: String,
      deviceDetected: Boolean,
      rawDetections: [{
        label: String,
        confidence: Number,
        box: {
          x: Number,
          y: Number,
          w: Number,
          h: Number
        }
      }]
    }
  }],
  typingMetrics: [{
    timestamp: Date,
    averageSpeed: Number, // chars per second
    anomalyType: {
      type: String,
      enum: ['copy_paste', 'speed_spike', 'normal']
    },
    details: mongoose.Schema.Types.Mixed
  }],
  plagiarismChecks: [{
    timestamp: Date,
    content: String,
    similarity: Number,
    source: String,
    details: mongoose.Schema.Types.Mixed
  }],
  alerts: [{
    timestamp: {
      type: Date,
      default: Date.now
    },
    type: {
      type: String,
      enum: ['video', 'typing', 'plagiarism']
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high']
    },
    message: String,
    acknowledged: {
      type: Boolean,
      default: false
    }
  }]
}, {
  timestamps: true
});

// Index for efficient queries
examSessionSchema.index({ student: 1, examId: 1 });
examSessionSchema.index({ status: 1 });

// Add method to flag a session
examSessionSchema.methods.flagSession = function(reason) {
  this.status = 'flagged';
  this.alerts.push({
    type: 'system',
    severity: 'high',
    message: reason
  });
  return this.save();
};

module.exports = mongoose.model('ExamSession', examSessionSchema);