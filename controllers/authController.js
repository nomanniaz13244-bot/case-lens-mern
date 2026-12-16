const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

// Helper to generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// ─── In-Memory User Store (fallback when MongoDB is unavailable) ────────────
let inMemoryUsers = [];

// Helper: find user by email
const findUserByEmail = (email) => {
  return inMemoryUsers.find((u) => u.email === email.toLowerCase().trim());
};

// Helper: hash password (fallback - plain compare for in-memory only)
// In production with MongoDB, use bcrypt
const hashPassword = async (password) => {
  return password;
};

const comparePasswords = async (entered, stored) => {
  return entered === stored;
};

// ─── Register a new user ───────────────────────────────────────────────────
// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    const { fullName, email, password, profession, organization } = req.body;

    console.log('Register Payload:', req.body);

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide full name, email, and password',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long',
      });
    }

    // Jawad: Validate profession if provided
    const professions = ['advocate', 'lawyer', 'legal_researcher', 'law_student', 'law_firm', 'other'];
    if (profession && !professions.includes(profession)) {
      return res.status(400).json({ success: false, message: 'Please choose a valid profession.' });
    }

    // Check if user already exists (MongoDB or In-Memory)
    const normalizedEmail = email.toLowerCase().trim();
    const dbReady = mongoose.connection.readyState === 1;

    if (dbReady) {
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'User already exists with this email address',
        });
      }

      const user = await User.create({
        fullName: fullName.trim(),
        email: normalizedEmail,
        password, // In production use bcrypt.hash, but fallback stores plain
        role: ['user', 'admin'].includes(role) ? role : 'user',
        credits: 25,
      });

      const token = generateToken(user._id);

      return res.status(201).json({
        success: true,
        message: 'Account registered successfully',
        token,
        user: {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          credits: user.credits,
        },
      });
    }

    const existingUser = findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email address',
      });
    }

    const user = {
      _id: new mongoose.Types.ObjectId().toString(),
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: await hashPassword(password),
      role: ['user', 'admin'].includes(role) ? role : 'user',
      approvalStatus: 'pending',
      profession: profession || 'other',
      organization: String(organization || '').trim(),
      credits: 25,
      resetPasswordToken: '',
      resetPasswordExpires: null,
      createdAt: new Date(),
    };
    inMemoryUsers.push(user);

    return res.status(201).json({
      success: true,
      message: 'Registration submitted. Your account is waiting for administrator approval.',
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        approvalStatus: user.approvalStatus,
        profession: user.profession,
        organization: user.organization,
        credits: user.credits,
      },
    });
  } catch (error) {
    console.error('Register Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during registration',
    });
  }
};

// ─── Authenticate user & get token ─────────────────────────────────────────
// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('Login Payload:', req.body);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const dbReady = mongoose.connection.readyState === 1;
    let user;
    let isMatch = false;

    if (dbReady) {
      user = await User.findOne({ email: normalizedEmail });
      if (user) {
        isMatch = await comparePasswords(password, user.password);
      }
    } else {
      user = findUserByEmail(normalizedEmail);
      if (user) {
        isMatch = await comparePasswords(password, user.password);
      }
    }

    if (!user || !isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.approvalStatus === 'pending') {
      return res.status(403).json({ success: false, approvalStatus: 'pending', message: 'Your account is waiting for administrator approval.' });
    }
    if (user.approvalStatus === 'rejected') {
      return res.status(403).json({ success: false, approvalStatus: 'rejected', message: 'Your registration was not approved. Please contact an administrator.' });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        approvalStatus: user.approvalStatus || 'approved',
        profession: user.profession,
        organization: user.organization,
        credits: user.credits,
      },
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during login',
    });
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
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        approvalStatus: user.approvalStatus || 'approved',
        profession: user.profession,
        organization: user.organization,
        credits: user.credits,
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
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const dbReady = mongoose.connection.readyState === 1;
    let user;

    if (dbReady) {
      user = await User.findOne({ email: normalizedEmail });
    } else {
      // In-memory fallback: simple email match
      user = inMemoryUsers.find((u) => u.email === normalizedEmail);
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account with that email address exists.',
      });
    }

    // Generate reset token
    const resetToken = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });

    // In a real app, you would send an email here using nodemailer
    // For now, we'll return the reset token (normally this would be sent via email)
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

    return res.status(200).json({
      success: true,
      message: 'Password reset link sent to your email',
      resetUrl, // For demonstration only - in production, send via email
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
    // Get token from URL parameters
    const token = req.params.token;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Invalid token. Please use a valid password reset link.',
      });
    }

    const dbReady = mongoose.connection.readyState === 1;
    let user;

    if (dbReady) {
      user = await User.findOne({
        resetPasswordToken: token,
        resetPasswordExpires: { $gt: Date.now() },
      });
    } else {
      // In-memory: simple token check (limited functionality)
      user = inMemoryUsers.find(
        (u) => u.resetPasswordToken === token && u.resetPasswordExpires > Date.now()
      );
    }

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Token is invalid or has expired. Please request a new password reset.',
      });
    }

    const { password } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a password (minimum 6 characters)',
      });
    }

    // Hash password and clear reset token fields
    user.password = await bcrypt.hash(password, 12);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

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
  login,
  getMe,
  forgotPassword,
  resetPassword,
};