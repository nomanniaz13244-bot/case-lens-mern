const createTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  let nodemailer;
  try {
    nodemailer = require('nodemailer');
  } catch {
    nodemailer = null;
  }

  if (!nodemailer || !user || !pass) {
    return null;
  }

  // For Gmail SMTP: host=smtp.gmail.com, port=587, secure=false (STARTTLS)
  // For SMTP port 465, secure=true. For port 587, secure=false.
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
};

const startupTransporter = createTransporter();
if (startupTransporter) {
  startupTransporter.verify((e) => (
    e ? console.error('SMTP VERIFY ERROR:', e.message) : console.log('SMTP VERIFY SUCCESS')
  ));
} else {
  console.log('SMTP not configured — DEV OTP logged');
}

const sendEmailWithFallback = async ({ to, subject, text, html, devLog }) => {
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER || 'noreply@caselens.ai';
  const transporter = createTransporter();

  if (!transporter) {
    console.log('SMTP not configured — DEV OTP:', devLog);
    return { sent: false, devFallback: true };
  }

  try {
    const info = await transporter.sendMail({ from, to, subject, text, html });
    // Log the response from the SMTP server
    console.log('OTP email response:', info.response);
    return { sent: true, devFallback: false };
  } catch (error) {
    console.error('OTP email error:', error.message);
    console.log(devLog);
    return { sent: false, devFallback: true };
  }
};

const sendOtpEmail = async ({ to, fullName, otp }) => {
  const res = await sendEmailWithFallback({
    to,
    subject: 'Your Case Lens AI verification code',
    text: `Hello ${fullName || 'Counsel'},\n\nYour Case Lens AI verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#ffffff;color:#000000;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#000000;">Case Lens AI Verification</h2>
      <p style="color:#111827;">Hello ${fullName || 'Counsel'},</p>
      <p style="color:#111827;">Your 6-digit verification code is:</p>
      <div style="margin:20px 0;padding:16px;background:#000000;color:#ffffff;font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;border-radius:8px;">${otp}</div>
      <p style="color:#4b5563;font-size:12px;">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
    </div>`,
    devLog: `[DEV OTP] Email: ${to} | OTP: ${otp}`,
  });
  return { ...res, devOtp: res.devFallback ? otp : undefined, otp: res.devFallback ? otp : undefined };
};

const sendResetPasswordEmail = async ({ to, fullName, resetUrl }) => {
  return sendEmailWithFallback({
    to,
    subject: 'Case Lens AI — Password Reset Link',
    text: `Hello ${fullName || 'Counsel'},\n\nReset your password using this link (valid for 1 hour):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#000;">Reset Your Password</h2>
      <p style="color:#374151;">Hello ${fullName || 'Counsel'},</p>
      <p style="color:#374151;">Click the button below to reset your Case Lens AI password (valid for 1 hour):</p>
      <p style="margin:20px 0;"><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#000;color:#fff;text-decoration:none;font-weight:700;border-radius:8px;">Reset Password</a></p>
      <p style="color:#6b7280;font-size:12px;">Or copy this link: ${resetUrl}</p>
    </div>`,
    devLog: `[DEV RESET LINK] Email: ${to} | Link: ${resetUrl}`,
  });
};

const sendApprovalEmail = async ({ to, fullName }) => {
  return sendEmailWithFallback({
    to,
    subject: 'Case Lens AI — Account Approved (+25 Free Credits)',
    text: `Hello ${fullName || 'Counsel'},\n\nYour Case Lens AI account has been approved! You have been awarded 25 free welcome credits. You can now log in.`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#000;">Account Approved</h2>
      <p style="color:#374151;">Hello ${fullName || 'Counsel'},</p>
      <p style="color:#374151;">Your Case Lens AI account has been approved by an administrator, and <strong>25 free welcome credits</strong> have been added to your account.</p>
    </div>`,
    devLog: `[DEV APPROVAL] Email: ${to} | Account approved with 25 credits`,
  });
};

const sendRejectionEmail = async ({ to, fullName }) => {
  return sendEmailWithFallback({
    to,
    subject: 'Case Lens AI — Registration Update',
    text: `Hello ${fullName || 'Counsel'},\n\nUnfortunately, your Case Lens AI registration was not approved. Please contact support if you believe this is an error.`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#000;">Registration Update</h2>
      <p style="color:#374151;">Hello ${fullName || 'Counsel'},</p>
      <p style="color:#374151;">Your Case Lens AI registration was not approved at this time.</p>
    </div>`,
    devLog: `[DEV REJECTION] Email: ${to} | Registration rejected`,
  });
};

module.exports = {
  sendOtpEmail,
  sendResetPasswordEmail,
  sendApprovalEmail,
  sendRejectionEmail,
};