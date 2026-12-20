const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Please provide your full name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email address'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters long'],
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    approvalStatus: {
      type: String,
      enum: ['pending_email', 'pending_approval', 'approved', 'rejected', 'pending'],
      default: 'approved',
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    otp: {
      type: String,
      default: '',
    },
    otpExpiry: {
      type: Date,
      default: null,
    },
    otpCode: {
      type: String,
      default: '',
    },
    otpExpires: {
      type: Date,
      default: null,
    },
    profession: {
      type: String,
      enum: ['advocate', 'lawyer', 'legal_researcher', 'law_student', 'law_firm', 'other'],
      default: 'other',
    },
    organization: {
      type: String,
      trim: true,
      default: '',
    },
    subscriptionPackageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPackage',
      default: null,
    },
    subscriptionPackageName: {
      type: String,
      trim: true,
      default: '',
    },
    subscriptionStatus: {
      type: String,
      enum: ['none', 'free', 'active', 'expired', 'cancelled'],
      default: 'none',
    },
    subscriptionStartedAt: {
      type: Date,
      default: null,
    },
    subscriptionEndsAt: {
      type: Date,
      default: null,
    },
    subscription: {
      plan: { type: String, default: 'Free' },
      status: { type: String, enum: ['none', 'active', 'expired', 'cancelled'], default: 'none' },
      startDate: { type: Date, default: null },
      endDate: { type: Date, default: null },
    },
    credits: {
      type: Number,
      default: 25,
      min: -1,
    },
    creditsUsed: {
      type: Number,
      default: 0,
      min: 0,
    },
    packageCreditsGranted: {
      type: Number,
      default: 0,
      min: 0,
    },
    packageCreditsInitialized: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    resetToken: {
      type: String,
      default: '',
    },
    resetTokenExpiry: {
      type: Date,
      default: null,
    },
    resetPasswordToken: String,
    resetPasswordExpires: Date,
    // Subscription & Credits fields
    plan: {
      type: String,
      default: 'Freemium',
      trim: true,
    },
    planExpiry: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Hash password with bcrypt before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Helper method to compare entered password with hashed password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate password reset token
userSchema.methods.createPasswordResetToken = function () {
  const resetToken = Math.floor(100000 + Math.random() * 900000) + '';
  this.resetPasswordToken = resetToken;
  this.resetPasswordExpires = Date.now() + 10 * 60 * 1000; // 10 minutes expiry
  return resetToken;
};

// Alias for convenience
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);