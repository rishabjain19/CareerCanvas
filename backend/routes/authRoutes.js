const express = require("express");
const router = express.Router();
const {
  registerUser,
  requestRegisterOtp,
  verifyRegisterOtp,
  loginUser,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  resetPassword,
  getProfile,
  updateProfile,
} = require("../controllers/authController");
const protect = require("../middleware/authMiddleware");
const {
  loginLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
  resetPasswordLimiter,
} = require("../middleware/rateLimitMiddleware");

// Registration (OTP verified)
router.post("/register/request-otp", otpRequestLimiter, requestRegisterOtp);
router.post("/register/verify-otp", otpVerifyLimiter, verifyRegisterOtp);
router.post("/register", registerUser); // returns 403 — OTP required

// Login (rate-limited + per-account lockout)
router.post("/login", loginLimiter, loginUser);

// Forgot password (OTP verified -> single-use reset token)
router.post("/forgot-password", otpRequestLimiter, requestPasswordResetOtp);
router.post(
  "/forgot-password/verify-otp",
  otpVerifyLimiter,
  verifyPasswordResetOtp
);
router.post("/reset-password", resetPasswordLimiter, resetPassword);

// Profile (protected)
router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);

module.exports = router;
