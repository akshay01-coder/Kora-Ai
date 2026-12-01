import mongoose from 'mongoose';

const roundResultSchema = new mongoose.Schema(
  {
    roundName: { type: String, required: true },
    roundKey: { type: String, required: true }, // 'aptitude' | 'cs_core' | 'dsa' | 'interview'
    difficulty: { type: String, default: 'Medium' },
    totalQuestions: { type: Number, default: 0 },
    attempted: { type: Number, default: 0 },
    skipped: { type: Boolean, default: false },
    score: { type: Number, default: null },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ['Full Drive', 'Direct Interview', 'Practice Sprint'],
      required: true,
    },
    label: {
      type: String,
      default: '',
    },
    rounds: {
      type: [roundResultSchema],
      default: [],
    },
    overallScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    interviewTranscript: {
      type: [
        {
          role: { type: String, enum: ['kora', 'candidate', 'system'] },
          text: String,
          codeSnapshot: String,
          language: String,
          timestamp: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    aiReview: {
      strengths: { type: [String], default: [] },
      areasToImprove: { type: [String], default: [] },
      communicationRating: { type: Number, default: 0 },
      technicalDepthRating: { type: Number, default: 0 },
      codeReviewNotes: { type: String, default: '' },
    },
    emailSent: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Attempt', attemptSchema);
