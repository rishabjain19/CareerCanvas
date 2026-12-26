const RESEND_API_URL = 'https://api.resend.com/emails';

const buildOtpEmail = ({ otp, purpose, name }) => {
  const isRegister = purpose === 'register';
  const subject = isRegister
    ? `${otp} is your CareerCanvas verification code`
    : `${otp} is your CareerCanvas password reset code`;

  const heading = isRegister ? 'Verify your email' : 'Reset your password';
  const greeting = name ? `Hi ${name},` : 'Hi there,';
  const intro = isRegister
    ? 'Use the verification code below to finish creating your CareerCanvas account.'
    : 'Use the verification code below to reset your CareerCanvas password.';
  const safety = isRegister
    ? 'If you did not try to create a CareerCanvas account, you can safely ignore this email.'
    : 'If you did not request a password reset, you can safely ignore this email — your password has not changed.';

  const text = `${greeting}\n\n${intro}\n\nVerification code: ${otp}\n\nThis code expires in 10 minutes. Do not share it with anyone.\n\n${safety}\n\n— CareerCanvas`;

  const html = `
    <div style="background:#F9F6F0;padding:32px 16px;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1A1A1A;">
      <div style="max-width:480px;margin:0 auto;background:#FDFAF6;border:1px solid rgba(44,37,35,0.1);border-radius:16px;padding:32px;">
        <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6B8F71;">CareerCanvas</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#1A1A1A;">${heading}</h1>
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#2C2523;">${greeting}</p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#2C2523;">${intro}</p>
        <div style="background:#F2EDE5;border:1px solid rgba(107,143,113,0.3);border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
          <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#1A1A1A;font-family:monospace;">${otp}</span>
        </div>
        <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#8C8070;">This code expires in <strong>10 minutes</strong>. Never share it with anyone.</p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#8C8070;">${safety}</p>
      </div>
    </div>
  `;

  return { subject, text, html };
};

const sendOtpEmail = async ({ to, otp, purpose, name }) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    const err = new Error('Email service is not configured on the server (missing RESEND_API_KEY)');
    err.statusCode = 500;
    throw err;
  }

  const from = process.env.EMAIL_FROM || 'CareerCanvas <onboarding@resend.dev>';
  const { subject, text, html } = buildOtpEmail({ otp, purpose, name });

  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      html,
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    console.error('Resend API error:', response.status, errBody);
    const err = new Error('Failed to send verification email. Please try again later.');
    err.statusCode = 502;
    throw err;
  }

  return response.json();
};

module.exports = { sendOtpEmail };
