const mongoose = require('mongoose');

const MatchedSourceSchema = new mongoose.Schema({
  url: { type: String },
  excerpt: { type: String },
  similarity: { type: Number, required: true, min: 0, max: 1 },
  matchedText: String,
  originalText: String
});

const RevisionSchema = new mongoose.Schema({
  content: String,
  timestamp: { type: Date, default: Date.now },
  plagiarismScore: Number,
  matchedSources: [MatchedSourceSchema]
});

const AnswerSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  questionId: { type: String, required: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSession', required: true },
  answerText: { type: String, required: true },
  plagiarismScore: { type: Number, required: true },
  aiScore: { type: Number },
  matchedSources: { type: [MatchedSourceSchema], default: [] },
  characterCount: Number,
  metadata: {
    timeSpent: Number, // Time spent on this answer in seconds
    editCount: Number, // Number of edits made
    lastModified: Date
  },
  revisionHistory: [RevisionSchema],
  grading: {
    score: Number,
    feedback: String,
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    gradedAt: Date
  },
  createdAt: { type: Date, default: Date.now }
});

// Indexes for efficient querying
AnswerSchema.index({ sessionId: 1, questionId: 1 });
AnswerSchema.index({ studentId: 1, createdAt: -1 });
AnswerSchema.index({ plagiarismScore: 1 }); // For finding high plagiarism scores

// Virtual for getting the latest revision
AnswerSchema.virtual('latestRevision').get(function() {
  if (this.revisionHistory && this.revisionHistory.length > 0) {
    return this.revisionHistory[this.revisionHistory.length - 1];
  }
  return null;
});

module.exports = mongoose.model('Answer', AnswerSchema);
