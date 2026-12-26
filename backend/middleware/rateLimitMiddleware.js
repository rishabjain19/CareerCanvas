const { rateLimit } = require('express-rate-limit');

const buildLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
  });

// Login attempts: 20 per 15 min per IP (paired with per-account lockout in authController)
const loginLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many login attempts from this network. Please wait 15 minutes and try again.',
});

// OTP send/resend: 6 per 15 min per IP (prevents email bombing & protects email quota)
const otpRequestLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 6,
  message: 'Too many verification code requests. Please wait 15 minutes and try again.',
});

// OTP verification guesses: 15 per 15 min per IP
const otpVerifyLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many verification attempts. Please wait 15 minutes and try again.',
});

// Password reset submissions: 10 per 15 min per IP
const resetPasswordLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password reset requests. Please wait 15 minutes and try again.',
});

module.exports = {
  loginLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
  resetPasswordLimiter,
};
