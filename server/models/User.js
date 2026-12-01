import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    course: {
      type: String,
      default: 'B.Tech',
      trim: true,
    },
    branch: {
      type: String,
      default: 'Computer Science',
      trim: true,
    },
    graduationYear: {
      type: String,
      default: '2027',
      trim: true,
    },
    latestResume: {
      fileName: { type: String, default: '' },
      rawText: { type: String, default: '' },
      parsed: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },
      uploadedAt: { type: Date, default: null },
    },
    seenQuestionHashes: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
