const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const { sendOtpEmail, sendResetPasswordEmail } = require('../services/emailService');

const resendCooldowns = new Map();

// Helper to generate JWT Token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// ─── In-Memory User Store (fallback when MongoDB is unavailable) ────────────
let inMemoryUsers = [];

// Helper: find user by email
const findUserByEmail = (email) => {
  return inMemoryUsers.find((u) => u.email === email.toLowerCase().trim());
};

// Helper: hash password with bcrypt
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

const comparePasswords = async (entered, stored) => {
  return await bcrypt.compare(entered, stored);
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ─── Register a new user ───────────────────────────────────────────────────
// @desc    Register a new user (role hardcoded to 'user' — prevents role escalation)
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    console.log('REGISTER INPUT:', { fullName: req.body.fullName, email: req.body.email, hasPassword: !!req.body.password });

    const { email, password, fullName, profession, organization } = req.body || {};

    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!fullName || !cleanEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide full name, email, and password.',
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    const professions = ['advocate', 'lawyer', 'legal_researcher', 'law_student', 'law_firm', 'other'];
    if (profession && !professions.includes(profession)) {
      return res.status(400).json({ success: false, message: 'Please choose a valid profession.' });
    }

    const dbReady = mongoose.connection.readyState === 1;

    if (dbReady) {
      let user = await User.findOne({ email: cleanEmail });
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const hashedOtp = await bcrypt.hash(otp, 10);
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

      if (user) {
        if (!user.emailVerified) {
          user.otp = hashedOtp;
          user.otpExpiry = otpExpiry;
          await user.save();
          const emailResult = await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });
          const devOtp = (process.env.NODE_ENV !== 'production' || emailResult.devFallback) ? otp : undefined;
          return res.status(200).json({
            success: true,
            requiresOtp: true,
            email: cleanEmail,
            message: 'OTP resent. Please verify.',
            ...(devOtp ? { devOtp } : {}),
          });
        }
        return res.status(400).json({ success: false, message: 'User already exists.' });
      }

      user = await User.create({
        fullName: fullName.trim(),
        email: cleanEmail,
        password,
        profession: profession || 'other',
        organization: organization || '',
        emailVerified: false,
        isActive: true,
        approvalStatus: 'approved',
        role: 'user',
        credits: 0,
        subscriptionStatus: 'none',
        subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
        otp: hashedOtp,
        otpExpiry,
      });

      const emailResult = await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });
      const devOtp = (process.env.NODE_ENV !== 'production' || emailResult.devFallback) ? otp : undefined;

      return res.status(201).json({
        success: true,
        message: 'OTP sent to your email. Please verify.',
        ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
      });
    }

    const existingUser = findUserByEmail(cleanEmail);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email address',
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const memUser = {
      _id: new mongoose.Types.ObjectId().toString(),
      fullName: fullName.trim(),
      email: cleanEmail,
      password: await hashPassword(password),
      role: 'user',
      emailVerified: false,
      approvalStatus: 'approved',
      isActive: true,
      profession: profession || 'other',
      organization: organization || '',
      credits: 0,
      otp: hashedOtp,
      otpExpiry: new Date(Date.now() + 10 * 60 * 1000),
      subscriptionStatus: 'none',
      subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
      resetPasswordToken: '',
      resetPasswordExpires: null,
      createdAt: new Date(),
    };
    inMemoryUsers.push(memUser);
    await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });

    return res.status(201).json({
      success: true,
      message: 'OTP sent to your email. Please verify.',
      devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    });
  } catch (error) {
    console.error('REGISTER ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Verify Email OTP ───────────────────────────────────────────────────────
const verifyOtp = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    if (!cleanEmail || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP code are required.' });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    const dbReady = mongoose.connection.readyState === 1;
    const user = dbReady ? await User.findOne({ email: cleanEmail }) : findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (user.emailVerified) {
      return res.status(200).json({
        success: true,
        approvalStatus: user.approvalStatus,
        message: 'Email already verified. You can now login.',
      });
    }
    if (!user.otp || !user.otpExpiry) {
      return res.status(400).json({ success: false, message: 'No OTP requested.' });
    }
    if (new Date(user.otpExpiry).getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });
    }

    const match = await bcrypt.compare(otp, user.otp);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Invalid OTP.' });
    }

    user.emailVerified = true;
    user.otp = undefined;
    user.otpExpiry = undefined;
    user.otpCode = undefined;
    user.otpExpires = undefined;
    if ((user.credits ?? 0) === 0) {
      user.credits = 25;
    }
    if (dbReady) await user.save();
    const token = generateToken(user._id, user.role);

    return res.status(200).json({
      success: true,
      emailVerified: true,
      token,
      user: {
        id: user._id,
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: user.isActive !== false,
        emailVerified: user.emailVerified !== false,
        approvalStatus: user.approvalStatus || 'approved',
        profession: user.profession,
        organization: user.organization,
        credits: user.credits ?? 0,
        plan: user.plan || 'Free',
        subscription: user.subscription || {
          plan: user.plan || 'Free',
          status: user.subscriptionStatus === 'active' ? 'active' : 'none',
          startDate: user.subscriptionStartedAt || null,
          endDate: user.subscriptionEndsAt || null,
        },
      },
      approvalStatus: user.approvalStatus,
      message: 'Email verified. You can now login.',
    });
  } catch (error) {
    console.error('AUTH ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Resend Email OTP ───────────────────────────────────────────────────────
const resendOtp = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return res.status(400).json({ success: false, message: 'Email is required.' });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    const dbReady = mongoose.connection.readyState === 1;
    const user = dbReady ? await User.findOne({ email: cleanEmail }) : findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (user.emailVerified) {
      return res.status(400).json({ success: false, message: 'Already verified.' });
    }

    const lastSent = resendCooldowns.get(cleanEmail) || 0;
    const remainingSec = Math.ceil((30000 - (Date.now() - lastSent)) / 1000);
    if (remainingSec > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${remainingSec}s before requesting another OTP.`,
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    user.otp = hashedOtp;
    user.otpExpiry = otpExpiry;
    if (dbReady) await user.save();

    resendCooldowns.set(cleanEmail, Date.now());
    const emailResult = await sendOtpEmail({ to: cleanEmail, fullName: user.fullName, otp });
    const devOtp = (process.env.NODE_ENV !== 'production' || emailResult.devFallback) ? otp : undefined;
    return res.status(200).json({
      success: true,
      message: 'OTP resent.',
      ...(devOtp ? { devOtp } : {}),
    });
  } catch (error) {
    console.error('AUTH ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Authenticate user & get token ─────────────────────────────────────────
// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;

    if (!cleanEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password.',
      });
    }

    console.log('LOGIN INPUT email:', cleanEmail, 'hasPassword:', !!password);

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    const dbReady = mongoose.connection.readyState === 1;
    let user = null;
    let isMatch = false;

    if (dbReady) {
      user = await User.findOne({ email: cleanEmail }).lean();
      if (user) {
        console.log('USER FOUND:', !!user, 'stored hash length:', user.password?.length);
        isMatch = await bcrypt.compare(password, user.password);
        console.log('BCRYPT COMPARE RESULT:', isMatch);
      }
    } else {
      user = findUserByEmail(cleanEmail);
      if (user) {
        isMatch = await comparePasswords(password, user.password);
      }
    }

    if (!user || !isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    if (user.emailVerified === false) {
      return res.status(403).json({
        success: false,
        needsVerification: true,
        email: cleanEmail,
        message: 'Please verify your email first. Check your inbox for the OTP.',
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({ success: false, message: 'Account suspended.' });
    }

    const token = generateToken(user._id, user.role);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: {
        id: user._id,
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: user.isActive !== false,
        emailVerified: user.emailVerified !== false,
        approvalStatus: user.approvalStatus || 'approved',
        profession: user.profession,
        organization: user.organization,
        credits: user.credits ?? 0,
        plan: user.plan || 'Free',
        subscription: user.subscription || {
          plan: user.plan || 'Free',
          status: user.subscriptionStatus === 'active' ? 'active' : 'none',
          startDate: user.subscriptionStartedAt || null,
          endDate: user.subscriptionEndsAt || null,
        },
      },
    });
  } catch (error) {
    console.error('AUTH ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Get current logged in user profile ────────────────────────────────────
// @desc    Get current logged in user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    let user;

    if (mongoose.connection.readyState === 1) {
      user = await User.findById(req.user._id).select('-password');
    } else {
      user = inMemoryUsers.find((u) => u._id === req.user?._id) || {
        _id: req.user ? req.user._id : 'memory-user-id',
        fullName: req.user ? req.user.fullName : 'Memory User',
        email: req.user ? req.user.email : 'memory@example.com',
        role: req.user ? req.user.role : 'user',
        credits: req.user ? req.user.credits : 25,
        createdAt: new Date(),
      };
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: user.isActive !== false,
        emailVerified: user.emailVerified !== false,
        approvalStatus: user.approvalStatus || 'approved',
        profession: user.profession,
        organization: user.organization,
        credits: user.credits ?? 0,
        plan: user.plan || 'Free',
        planExpiry: user.planExpiry || null,
        subscription: user.subscription || {
          plan: user.plan || 'Free',
          status: user.subscriptionStatus === 'active' ? 'active' : 'none',
          startDate: user.subscriptionStartedAt || null,
          endDate: user.subscriptionEndsAt || null,
        },
        subscriptionPackageName: user.subscriptionPackageName,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionStartedAt: user.subscriptionStartedAt,
        subscriptionEndsAt: user.subscriptionEndsAt,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('GetMe Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error fetching user profile',
    });
  }
};

// ─── Forgot Password ───────────────────────────────────────────────────────
// @desc    Forgot password - send reset link via email
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email',
      });
    }

    const normalizedEmail = (email || '').trim().toLowerCase();
    // Validate email format
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address' });
    }

    const dbReady = mongoose.connection.readyState === 1;
    const user = dbReady
      ? await User.findOne({ email: normalizedEmail })
      : inMemoryUsers.find((u) => u.email === normalizedEmail);

    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      user.resetToken = hashedToken;
      user.resetTokenExpiry = expiry;
      user.resetPasswordToken = hashedToken;
      user.resetPasswordExpires = expiry;
      if (dbReady) {
        await user.save({ validateBeforeSave: false });
      }

      const frontendBase = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
      const resetUrl = `${frontendBase}/reset-password/${rawToken}`;
      await sendResetPasswordEmail({ to: normalizedEmail, fullName: user.fullName, resetUrl });
    }

    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
    });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during forgot password process.',
    });
  }
};

// ─── Reset Password ────────────────────────────────────────────────────────
// @desc    Reset password with token
// @route   POST /api/auth/reset-password/:token
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const rawToken = req.params.token;

    if (!rawToken) {
      return res.status(400).json({
        success: false,
        message: 'Invalid token. Please use a valid password reset link.',
      });
    }

    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const dbReady = mongoose.connection.readyState === 1;
    let user;

    if (dbReady) {
      user = await User.findOne({
        $or: [
          { resetToken: hashedToken, resetTokenExpiry: { $gt: Date.now() } },
          { resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: Date.now() } },
        ],
      });
    } else {
      user = inMemoryUsers.find(
        (u) => (u.resetToken === hashedToken && u.resetTokenExpiry > Date.now()) ||
          (u.resetPasswordToken === hashedToken && u.resetPasswordExpires > Date.now())
      );
    }

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Token is invalid or has expired. Please request a new password reset.',
      });
    }

    const nextPassword = req.body.newPassword || req.body.password;

    if (!nextPassword || nextPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a password (minimum 6 characters)',
      });
    }

    // Update password (User model pre-save hook hashes it when dbReady)
    user.password = dbReady ? nextPassword : await hashPassword(nextPassword);
    user.resetToken = '';
    user.resetTokenExpiry = null;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    if (dbReady) {
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    console.error('Reset Password Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during password reset process.',
    });
  }
};

// Export all functions
module.exports = {
  register,
  verifyOtp,
  resendOtp,
  login,
  getMe,
  forgotPassword,
  resetPassword,
};