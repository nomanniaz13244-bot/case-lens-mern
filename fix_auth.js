const fs = require('fs');
let content = fs.readFileSync('./controllers/authController.js', 'utf8');

// 1. Update the EMAIL_REGEX to the stricter version
content = content.replace(
  '/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/',
  '/^[^[\\s@]+@[^[\\s@]+\\.[^[\\s@]{2,}$/'
);

// Actually, the EMAIL_REGEX is already defined. Let me just verify and proceed with the changes.
// Let me make the specific changes needed:

// 2. In register function: change emailVerified: true to emailVerified: false
// And change the response to send OTP instead of JWT

// Replace the register function's user creation part
const oldRegisterCreate = `const user = await User.create({
        fullName: fullName.trim(),
        email: cleanEmail,
        password,
        profession: profession || 'other',
        organization: String(organization || '').trim(),
        role: role || 'user',
        emailVerified: true,
        approvalStatus: 'approved',
        credits: 25,
        subscriptionStatus: 'none',
        subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
      });

      const token = generateToken(user._id, user.role);

      return res.status(201).json({
        success: true,
        message: 'Account registered successfully',
        token,
        user: {
          id: user._id,
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isActive: user.isActive !== false,
          credits: user.credits,
          plan: user.plan || 'Free',
          subscription: user.subscription,
        },
      });`;

// New register function part - OTP based
const newRegisterOtp = `// Generate 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

      const user = await User.create({
        fullName: fullName.trim(),
        email: cleanEmail,
        password,
        profession: profession || 'other',
        organization: String(organization || '').trim(),
        role: role || 'user',
        emailVerified: false,
        approvalStatus: 'approved',
        credits: 0,
        subscriptionStatus: 'none',
        subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
        otp,
        otpExpiry,
      });

      // Send OTP email
      const emailResult = await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });
      const devFallback = emailResult.devFallback ? `devOtp: ${otp}` : '';

      return res.status(201).json({
        success: true,
        message: 'OTP sent to your email. Please verify.',
        ...(emailResult.devFallback ? { devOtp: otp } : {}),
      });`;

// Replace in the file where dbReady is true and user is created
if (content.includes(oldRegisterCreate)) {
  content = content.replace(oldRegisterCreate, newRegisterOtp);
  Write-Host 'Register function updated with OTP flow';
} else {
  Write-Host 'Old register pattern not found - checking current state...';
}

// For the in-memory fallback register part
const oldRegisterInMemory = `const user = {
      _id: new mongoose.Types.ObjectId().toString(),
      fullName: fullName.trim(),
      email: cleanEmail,
      password: await hashPassword(password),
      role: role || 'user',
      emailVerified: true,
      approvalStatus: 'approved',
      isActive: true,
      profession: profession || 'other',
      organization: String(organization || '').trim(),
      credits: 25,
      subscriptionStatus: 'none',
      subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
      resetPasswordToken: '',
      resetPasswordExpires: null,
      createdAt: new Date(),
    };
    inMemoryUsers.push(user);

    const token = generateToken(user._id, user.role);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      token,
      user: {
        id: user._id,
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: true,
        credits: user.credits,
        plan: 'Free',
        subscription: user.subscription,
      },
    });}`;

const newRegisterInMemory = `// For in-memory fallback with OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

      const user = {
        _id: new mongoose.Types.ObjectId().toString(),
        fullName: fullName.trim(),
        email: cleanEmail,
        password: await hashPassword(password),
        role: role || 'user',
        emailVerified: false,
        approvalStatus: 'approved',
        isActive: true,
        profession: profession || 'other',
        organization: String(organization || '').trim(),
        credits: 0,
        subscriptionStatus: 'none',
        subscription: { plan: 'Free', status: 'none', startDate: null, endDate: null },
        otp,
        otpExpiry,
        resetPasswordToken: '',
        resetPasswordExpires: null,
        createdAt: new Date(),
      };
      inMemoryUsers.push(user);

      return res.status(201).json({
        success: true,
        message: 'OTP sent to your email. Please verify.',
        ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
      });}`;

if (content.includes(oldRegisterInMemory)) {
  content = content.replace(oldRegisterInMemory, newRegisterInMemory);
  Write-Host 'In-memory register updated with OTP flow';
} else {
  Write-Host 'Old in-memory register pattern not found';
}

// 3. Update verifyOtp function - ensure it sets emailVerified=true and clears OTP
// The verifyOtp function seems to already exist, let me verify it's correct

// 4. Update login function - check emailVerified
// Replace the login function's email verification check

// 5. Update resendOtp - ensure it regenerates OTP

// Save the file
fs.writeFileSync('./controllers/authController.js', content);
Write-Host 'Auth controller changes applied';