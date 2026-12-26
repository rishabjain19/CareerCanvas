const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const PendingOtp = require("../models/PendingOtp");
const { sendOtpEmail } = require("../utils/emailService");

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const isValidPassword = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  /[A-Z]/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

// helper to sign an auth JWT for a given userId
const generateAuthToken = (userId, rememberMe = true) =>
  jwt.sign({ userId, purpose: "auth" }, process.env.JWT_SECRET, {
    expiresIn: rememberMe ? "7d" : "1d",
  });

// single-use short-lived reset token bound to current passwordChangedAt timestamp
const generateResetToken = (user) =>
  jwt.sign(
    {
      userId: user._id.toString(),
      purpose: "password-reset",
      pwTs: user.passwordChangedAt ? user.passwordChangedAt.getTime() : 0,
    },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );

// shapes the user object sent back to the frontend — keeps register/login/profile responses consistent
const shapeUserResponse = (user, token) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified ?? true,
  college: user.college,
  collegeYear: user.collegeYear,
  gpa: user.gpa,
  interests: user.interests,
  linkedin: user.linkedin,
  github: user.github,
  leetcode: user.leetcode,
  ...(token && { token }),
});

// @route   POST /api/auth/register/request-otp
// @access  Public
const requestRegisterOtp = async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body.email);
    const { password } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "Please provide name, email, and password" });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    if (!isValidPassword(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters and include an uppercase letter and a special character",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ message: "An account with this email already exists" });
    }

    const existingOtp = await PendingOtp.findOne({ email, purpose: "register" });
    if (existingOtp && existingOtp.resendAfter > new Date()) {
      const waitSeconds = Math.ceil(
        (existingOtp.resendAfter.getTime() - Date.now()) / 1000
      );
      return res.status(429).json({
        message: `Please wait ${waitSeconds}s before requesting another code`,
        retryAfterSeconds: waitSeconds,
      });
    }

    const otp = generateOtp();
    const [otpHash, passwordHash] = await Promise.all([
      bcrypt.hash(otp, 10),
      bcrypt.hash(password, 10),
    ]);

    // Send email before saving cooldown so a transient mail error does not lock the user out
    await sendOtpEmail({ to: email, otp, purpose: "register", name });

    const now = Date.now();
    await PendingOtp.findOneAndUpdate(
      { email, purpose: "register" },
      {
        email,
        purpose: "register",
        otpHash,
        payload: { name, passwordHash },
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        resendAfter: new Date(now + OTP_RESEND_COOLDOWN_MS),
        expiresAt: new Date(now + OTP_EXPIRY_MS),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      message: "Verification code sent to your email",
      email,
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      message: error.statusCode
        ? error.message
        : "Server error while sending verification code",
    });
  }
};

// @route   POST /api/auth/register/verify-otp
// @access  Public
const verifyRegisterOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = typeof req.body.otp === "string" ? req.body.otp.trim() : "";

    if (!email || !/^\d{6}$/.test(otp)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email and 6-digit code" });
    }

    const record = await PendingOtp.findOne({ email, purpose: "register" });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await record.deleteOne();
      return res.status(400).json({
        message: "Verification code expired or not found. Please request a new code.",
      });
    }

    if (record.attempts >= record.maxAttempts) {
      await record.deleteOne();
      return res.status(429).json({
        message: "Too many incorrect attempts. Please request a new verification code.",
      });
    }

    const isMatch = await bcrypt.compare(otp, record.otpHash);
    if (!isMatch) {
      record.attempts += 1;
      const remaining = record.maxAttempts - record.attempts;
      if (remaining <= 0) {
        await record.deleteOne();
        return res.status(429).json({
          message: "Too many incorrect attempts. Please request a new verification code.",
        });
      }
      await record.save();
      return res.status(400).json({
        message: `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      await record.deleteOne();
      return res
        .status(400)
        .json({ message: "An account with this email already exists" });
    }

    const user = await User.create({
      name: record.payload.name,
      email,
      password: record.payload.passwordHash,
      emailVerified: true,
    });

    await record.deleteOne();

    const token = generateAuthToken(user._id, true);
    return res.status(201).json(shapeUserResponse(user, token));
  } catch (error) {
    return res.status(500).json({
      message: "Server error during verification",
      error: error.message,
    });
  }
};

// @route   POST /api/auth/register (disabled — OTP verification required)
// @access  Public
const registerUser = async (req, res) => {
  return res.status(403).json({
    message:
      "Direct registration is disabled. Please verify your email using /api/auth/register/request-otp.",
  });
};

// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { password, rememberMe = true } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Please provide email and password" });
    }

    const user = await User.findOne({ email }).select(
      "+password +failedLoginAttempts +lockUntil"
    );

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Check temporary account lockout
    if (user.lockUntil && user.lockUntil > new Date()) {
      const minutesLeft = Math.max(
        1,
        Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000)
      );
      return res.status(423).json({
        message: `Account temporarily locked due to too many failed attempts. Try again in ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} or reset your password.`,
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates = { failedLoginAttempts: nextAttempts };

      if (nextAttempts >= MAX_FAILED_LOGINS) {
        updates.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        updates.failedLoginAttempts = 0;
        await User.findByIdAndUpdate(user._id, updates);
        return res.status(423).json({
          message:
            "Too many failed login attempts. Your account is locked for 15 minutes. You can also reset your password.",
        });
      }

      await User.findByIdAndUpdate(user._id, updates);
      const remaining = MAX_FAILED_LOGINS - nextAttempts;
      return res.status(401).json({
        message:
          remaining <= 2
            ? `Invalid email or password. ${remaining} attempt${remaining === 1 ? "" : "s"} left before temporary lockout.`
            : "Invalid email or password",
      });
    }

    // Reset lockout counters on successful login
    if (user.failedLoginAttempts || user.lockUntil) {
      await User.findByIdAndUpdate(user._id, {
        failedLoginAttempts: 0,
        lockUntil: null,
      });
    }

    const token = generateAuthToken(user._id, Boolean(rememberMe));
    return res.status(200).json(shapeUserResponse(user, token));
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server error during login", error: error.message });
  }
};

// @route   POST /api/auth/forgot-password
// @access  Public
const requestPasswordResetOtp = async (req, res) => {
  const genericResponse = {
    message:
      "If an account exists for this email, a verification code has been sent.",
    resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    expiresInSeconds: OTP_EXPIRY_MS / 1000,
  };

  try {
    const email = normalizeEmail(req.body.email);

    if (!email || !EMAIL_REGEX.test(email)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email address" });
    }

    const user = await User.findOne({ email }).select("_id name email");
    if (!user) {
      // Do not reveal whether the email exists
      return res.status(200).json(genericResponse);
    }

    const existingOtp = await PendingOtp.findOne({ email, purpose: "reset" });
    if (existingOtp && existingOtp.resendAfter > new Date()) {
      const waitSeconds = Math.ceil(
        (existingOtp.resendAfter.getTime() - Date.now()) / 1000
      );
      return res.status(429).json({
        message: `Please wait ${waitSeconds}s before requesting another code`,
        retryAfterSeconds: waitSeconds,
      });
    }

    const otp = generateOtp();
    const otpHash = await bcrypt.hash(otp, 10);

    await sendOtpEmail({
      to: email,
      otp,
      purpose: "reset",
      name: user.name,
    });

    const now = Date.now();
    await PendingOtp.findOneAndUpdate(
      { email, purpose: "reset" },
      {
        email,
        purpose: "reset",
        otpHash,
        payload: {},
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        resendAfter: new Date(now + OTP_RESEND_COOLDOWN_MS),
        expiresAt: new Date(now + OTP_EXPIRY_MS),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json(genericResponse);
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      message: error.statusCode
        ? error.message
        : "Server error while sending reset code",
    });
  }
};

// @route   POST /api/auth/forgot-password/verify-otp
// @access  Public
const verifyPasswordResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = typeof req.body.otp === "string" ? req.body.otp.trim() : "";

    if (!email || !/^\d{6}$/.test(otp)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid email and 6-digit code" });
    }

    const record = await PendingOtp.findOne({ email, purpose: "reset" });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await record.deleteOne();
      return res.status(400).json({
        message: "Verification code expired or not found. Please request a new code.",
      });
    }

    if (record.attempts >= record.maxAttempts) {
      await record.deleteOne();
      return res.status(429).json({
        message: "Too many incorrect attempts. Please request a new verification code.",
      });
    }

    const isMatch = await bcrypt.compare(otp, record.otpHash);
    if (!isMatch) {
      record.attempts += 1;
      const remaining = record.maxAttempts - record.attempts;
      if (remaining <= 0) {
        await record.deleteOne();
        return res.status(429).json({
          message: "Too many incorrect attempts. Please request a new verification code.",
        });
      }
      await record.save();
      return res.status(400).json({
        message: `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
    }

    const user = await User.findOne({ email }).select("_id passwordChangedAt");
    if (!user) {
      await record.deleteOne();
      return res.status(400).json({ message: "Unable to verify reset code" });
    }

    await record.deleteOne();
    const resetToken = generateResetToken(user);

    return res.status(200).json({
      message: "Code verified. You can now set a new password.",
      resetToken,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server error during code verification",
      error: error.message,
    });
  }
};

// @route   POST /api/auth/reset-password
// @access  Public (requires valid single-use resetToken)
const resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body;

    if (!resetToken || !newPassword) {
      return res
        .status(400)
        .json({ message: "Reset token and new password are required" });
    }

    if (!isValidPassword(newPassword)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters and include an uppercase letter and a special character",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({
        message: "Reset session expired or invalid. Please verify your email again.",
      });
    }

    if (decoded.purpose !== "password-reset") {
      return res.status(400).json({ message: "Invalid reset token" });
    }

    const user = await User.findById(decoded.userId).select(
      "+passwordChangedAt"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const currentTs = user.passwordChangedAt
      ? user.passwordChangedAt.getTime()
      : 0;
    if (decoded.pwTs !== currentTs) {
      return res.status(400).json({
        message: "This reset link has already been used. Please request a new code.",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    return res.status(200).json({
      message: "Password reset successful. Please log in with your new password.",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server error while resetting password",
      error: error.message,
    });
  }
};

// @route   GET /api/auth/profile
// @access  Private
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json(shapeUserResponse(user));
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Failed to fetch profile", error: error.message });
  }
};

// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const { college, collegeYear, gpa, interests, linkedin, github, leetcode } =
      req.body;

    const user = await User.findByIdAndUpdate(
      req.userId,
      { college, collegeYear, gpa, interests, linkedin, github, leetcode },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json(shapeUserResponse(user));
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Failed to update profile", error: error.message });
  }
};

module.exports = {
  registerUser,
  requestRegisterOtp,
  verifyRegisterOtp,
  loginUser,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  resetPassword,
  getProfile,
  updateProfile,
};
