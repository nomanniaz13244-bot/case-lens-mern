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

      // Fetch user from DB (MongoDB or In-Memory)
      if (mongoose.connection.readyState === 1) {
        if (!mongoose.isValidObjectId(decoded.id)) {
          return res.status(401).json({
            success: false,
            message: 'Not authorized, invalid session. Please log in again.',
          });
        }
        req.user = await User.findById(decoded.id).select('-password');
        if (!req.user) {
          return res.status(401).json({
            success: false,
            message: 'User no longer exists',
          });
        }
      } else {
        // In-memory fallback
        req.user = {
          _id: decoded.id,
          id: decoded.id,
          role: 'user',
          email: decoded.email || '',
        };
      }

      if (!req.user.isActive) {
        return res.status(403).json({ success: false, message: 'This account has been suspended. Contact an administrator.' });
      }

      if (req.user.approvalStatus === 'pending' || req.user.approvalStatus === 'rejected') {
        return res.status(403).json({ success: false, message: req.user.approvalStatus === 'pending' ? 'Your account is waiting for administrator approval.' : 'Your registration was not approved.' });
      }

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

// Optional admin middleware
const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Admin access required',
    });
  }
};

module.exports = { protect, admin };