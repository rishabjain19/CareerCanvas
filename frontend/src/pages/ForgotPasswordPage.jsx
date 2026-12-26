import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import OtpInput from "../components/OtpInput";

function IconMail() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 3-8 5-8-5V7l8 5 8-5Z" fill="currentColor" />
    </svg>
  );
}

function IconLock() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2Zm-6 7.7V15a1 1 0 1 1 2 0v1.7a2 2 0 1 1-2 0ZM10 9V7a2 2 0 0 1 4 0v2Z" fill="currentColor" />
    </svg>
  );
}

function IconEye() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5c-5 0-9 4.5-10 7 1 2.5 5 7 10 7s9-4.5 10-7c-1-2.5-5-7-10-7Zm0 11a4 4 0 1 1 4-4 4 4 0 0 1-4 4Zm0-6a2 2 0 1 0 2 2 2 2 0 0 0-2-2Z" fill="currentColor" />
    </svg>
  );
}

export default function ForgotPasswordPage() {
  const [step, setStep] = useState("email"); // "email" | "otp" | "reset" | "done"
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);

  const {
    requestPasswordResetOtp,
    verifyPasswordResetOtp,
    resetPassword,
    loading,
    error,
    clearError,
  } = useAuth();

  useEffect(() => {
    clearError();
  }, [clearError]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const hasUppercase = /[A-Z]/.test(newPassword);
  const hasSpecialCharacter = /[^A-Za-z0-9]/.test(newPassword);
  const hasMinimumLength = newPassword.length >= 8;

  let passwordLabel = "Weak";
  let passwordWidth = "18%";

  if (hasMinimumLength && hasUppercase && hasSpecialCharacter) {
    passwordLabel = "Strong";
    passwordWidth = "100%";
  } else if (hasMinimumLength && (hasUppercase || hasSpecialCharacter)) {
    passwordLabel = "Medium";
    passwordWidth = "65%";
  } else if (hasMinimumLength) {
    passwordLabel = "Weak";
    passwordWidth = "42%";
  }

  const displayedError = localError || error;

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setLocalError("");
    setNotice("");
    const result = await requestPasswordResetOtp(email);
    if (result.ok) {
      setStep("otp");
      setOtp("");
      setCooldown(result.data.resendAfterSeconds || 60);
      setNotice(
        result.data.message ||
          "If an account exists for this email, a verification code has been sent."
      );
    } else if (result.retryAfterSeconds) {
      setCooldown(result.retryAfterSeconds);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLocalError("");
    if (otp.length !== 6) return;
    const result = await verifyPasswordResetOtp(email, otp);
    if (result.ok) {
      setResetToken(result.resetToken);
      setNotice("");
      setStep("reset");
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || loading) return;
    setLocalError("");
    setNotice("");
    const result = await requestPasswordResetOtp(email);
    if (result.ok) {
      setOtp("");
      setCooldown(result.data.resendAfterSeconds || 60);
      setNotice("If an account exists, a new 6-digit code has been sent.");
    } else if (result.retryAfterSeconds) {
      setCooldown(result.retryAfterSeconds);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setLocalError("");

    if (newPassword !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }

    const result = await resetPassword(resetToken, newPassword);
    if (result.ok) {
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
      setStep("done");
    }
  };

  return (
    <div className="register-shell">
      <div className="register-shell__glow register-shell__glow--left" />
      <div className="register-shell__glow register-shell__glow--right" />

      <div className="register-card register-card--modern page-reveal">
        <div className="register-brand">
          <div className="register-brand__mark">CC</div>
          <p>
            Career<em>Canvas</em>
            <span>Recover access to your account securely with a one-time code.</span>
          </p>
        </div>

        {step === "email" && (
          <>
            <h1 className="register-header">Forgot Password</h1>
            <p className="register-subheader">
              Enter the email linked to your account and we&apos;ll send a 6-digit verification code.
            </p>

            {displayedError && (
              <div className="register-error" role="alert">
                {displayedError}
              </div>
            )}

            <form onSubmit={handleRequestOtp} className="register-form">
              <div className="register-field">
                <label htmlFor="reset-email">Email</label>
                <div className="register-input-shell">
                  <span className="register-icon"><IconMail /></span>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@example.com"
                    className="register-input"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="register-cta">
                <span>{loading ? "Sending code…" : "Send Reset Code"}</span>
                <span aria-hidden="true">→</span>
              </button>
            </form>
          </>
        )}

        {step === "otp" && (
          <>
            <h1 className="register-header">Enter Reset Code</h1>
            <p className="register-subheader">
              Enter the 6-digit code sent to <strong>{email}</strong>. It expires in 10 minutes.
            </p>

            {notice && !displayedError && (
              <div className="auth-success" role="status">
                {notice}
              </div>
            )}

            {displayedError && (
              <div className="register-error" role="alert">
                {displayedError}
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="register-form">
              <div className="register-field">
                <label>Verification Code</label>
                <OtpInput value={otp} onChange={setOtp} disabled={loading} />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="register-cta"
              >
                <span>{loading ? "Verifying…" : "Verify Code"}</span>
                <span aria-hidden="true">→</span>
              </button>
            </form>

            <div className="otp-meta">
              <button
                type="button"
                className="otp-link-btn"
                onClick={handleResend}
                disabled={cooldown > 0 || loading}
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
              </button>
              <button
                type="button"
                className="otp-link-btn otp-link-btn--muted"
                onClick={() => {
                  clearError();
                  setLocalError("");
                  setNotice("");
                  setOtp("");
                  setStep("email");
                }}
                disabled={loading}
              >
                Change email
              </button>
            </div>
          </>
        )}

        {step === "reset" && (
          <>
            <h1 className="register-header">Set New Password</h1>
            <p className="register-subheader">
              Choose a strong new password. All previous sessions will be signed out automatically.
            </p>

            {displayedError && (
              <div className="register-error" role="alert">
                {displayedError}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="register-form">
              <div className="register-field">
                <label htmlFor="new-password">New Password</label>
                <div className="register-input-shell register-input-shell--password">
                  <span className="register-icon"><IconLock /></span>
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Enter new password"
                    className="register-input"
                  />
                  <button
                    type="button"
                    className="register-visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <IconEye />
                  </button>
                </div>

                <div className="register-strength">
                  <div className="register-strength__label">
                    <span>Password strength</span>
                    <strong>{passwordLabel}</strong>
                  </div>
                  <div className="register-strength__track" aria-hidden="true">
                    <span style={{ width: passwordWidth }} />
                  </div>
                  <p>Use 8+ characters with an uppercase letter and a special character.</p>
                </div>
              </div>

              <div className="register-field">
                <label htmlFor="confirm-password">Confirm Password</label>
                <div className="register-input-shell">
                  <span className="register-icon"><IconLock /></span>
                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Re-enter new password"
                    className="register-input"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="register-cta">
                <span>{loading ? "Updating…" : "Reset Password"}</span>
                <span aria-hidden="true">→</span>
              </button>
            </form>
          </>
        )}

        {step === "done" && (
          <>
            <h1 className="register-header">Password Updated</h1>
            <div className="auth-success" role="status">
              Your password has been reset successfully. You can now log in with your new password.
            </div>
            <Link to="/login" className="register-cta" style={{ textDecoration: "none", display: "flex", justifyContent: "center" }}>
              <span>Back to Login</span>
              <span aria-hidden="true">→</span>
            </Link>
          </>
        )}

        {step !== "done" && (
          <p className="register-footer">
            Remembered your password?{" "}
            <Link to="/login" className="register-footer__link">
              Login
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
