import { useRef } from "react";

export default function OtpInput({ value, onChange, disabled = false }) {
  const inputRefs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");

  const focusIndex = (idx) => {
    const el = inputRefs.current[idx];
    if (el) el.focus();
  };

  const handleChange = (index, raw) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    // Handle paste/autofill of multiple digits inside one box
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      const next = Array.from({ length: 6 }, (_, i) => chars[i] || "");
      onChange(next.join(""));
      focusIndex(Math.min(chars.length, 5));
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    onChange(next.join(""));

    if (index < 5) {
      focusIndex(index + 1);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      focusIndex(index - 1);
    } else if (e.key === "ArrowLeft" && index > 0) {
      focusIndex(index - 1);
    } else if (e.key === "ArrowRight" && index < 5) {
      focusIndex(index + 1);
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = Array.from({ length: 6 }, (_, i) => pasted[i] || "");
    onChange(next.join(""));
    focusIndex(Math.min(pasted.length, 5));
  };

  return (
    <div className="otp-grid" onPaste={handlePaste}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={6}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          aria-label={`Verification digit ${index + 1}`}
          className="otp-digit"
          autoFocus={index === 0}
        />
      ))}
    </div>
  );
}
