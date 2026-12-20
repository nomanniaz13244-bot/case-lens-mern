const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

// ─── In-Memory User Store (fallback when MongoDB is unavailable) ────────────
let inMemoryUsers = [];

// Helper: find user by email
const findUserByEmail = (email) => {
  return inMemoryUsers.find((u) => u.email === email.toLowerCase().trim());
};

// Helper: hash password (fallback - plain compare for in-memory only)
const hashPassword = async (password) => {
  // For in-memory fallback, store plain password and compare plain
  // In production with MongoDB, use bcrypt
  return password;
};

const comparePasswords = async (entered, stored) => {
  return entered === stored;
};

// ─── PROTECT Middleware ────────────────────────────────────────────────────
// @desc    Authentication middleware
// @route   Protect all routes that need login
// @access  Private
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization && req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Fetch fresh user from DB (MongoDB or In-Memory)
      let dbUser = null;
      if (mongoose.connection.readyState === 1) {
        if (!mongoose.isValidObjectId(decoded.id)) {
          return res.status(401).json({
            success: false,
            message: 'Not authorized, invalid session. Please log in again.',
          });
        }
        // Fetch full user from DB - this ensures req.user.isActive and req.user.role
        // are always fresh from the database
        dbUser = await User.findById(decoded.id).select('-password');
        if (!dbUser) {
          return res.status(401).json({
            success: false,
            message: 'User no longer exists',
          });
        }
      } else {
        // In-memory fallback
        dbUser = inMemoryUsers.find((u) => u._id === decoded.id) || {
          _id: decoded.id,
          role: decoded.role || 'user',
          isActive: true,
          approvalStatus: 'approved',
          email: decoded.email || '',
          fullName: decoded.fullName || 'User',
        };
      }

      // CRITICAL CHECK: Only block when isActive is explicitly false; treat missing isActive as true
      if (dbUser.isActive === false) {
        return res.status(403).json({
          success: false,
          message: 'Account suspended.',
        });
      }

      // Email verification check - block unverified accounts
      if (dbUser.emailVerified === false) {
        return res.status(403).json({
          success: false,
          message: 'Please verify your email first. Check your inbox for the OTP.',
        });
      }

      req.user = {
        id: dbUser._id,
        _id: dbUser._id,
        role: dbUser.role || 'user',
        isActive: dbUser.isActive !== false,
        email: dbUser.email || '',
        fullName: dbUser.fullName || '',
        credits: dbUser.credits ?? 25,
        plan: dbUser.plan || 'Free',
        subscription: dbUser.subscription || {
          plan: dbUser.plan || 'Free',
          status: dbUser.subscriptionStatus === 'active' ? 'active' : 'none',
          startDate: dbUser.subscriptionStartedAt || null,
          endDate: dbUser.subscriptionEndsAt || null,
        },
      };

      return next();
    } catch (error) {
      console.error('Auth Middleware Error:', error.message);
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token failed or expired',
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token provided',
    });
  }

  next();
};

// Admin middleware - runs AFTER protect
const isAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin only',
    });
  }
  return next();
};

module.exports = { protect, admin: isAdmin, isAdmin };