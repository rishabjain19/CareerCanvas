const mongoose = require('mongoose');

const pendingOtpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    purpose: {
      type: String,
      enum: ['register', 'reset'],
      required: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    // Stores pending signup data (name, passwordHash) only until OTP verification completes
    payload: {
      name: { type: String, trim: true },
      passwordHash: { type: String },
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    resendAfter: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL index: auto-deletes expired OTP records
    },
  },
  {
    timestamps: true,
  }
);

// Only one active OTP per email + purpose at a time
pendingOtpSchema.index({ email: 1, purpose: 1 }, { unique: true });

module.exports = mongoose.model('PendingOtp', pendingOtpSchema);
