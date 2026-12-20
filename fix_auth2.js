const fs = require('fs');
let c = fs.readFileSync('./controllers/authController.js', 'utf8');

// We need to replace the register function. Let me find its exact position.
const startMarker = 'const register = async (req, res) => {';
const startIdx = c.indexOf(startMarker);
if (startIdx === -1) {
  console.log('register function not found');
  process.exit(1);
}

console.log('Found register function at index:', startIdx);
console.log('File length:', c.length);

// The new register function - as a single string to avoid escaping issues
const newRegister = [
  'const register = async (req, res) => {',
  '  try {',
  '    console.log("REGISTER INPUT:", { fullName: req.body.fullName, email: req.body.email, hasPassword: !!req.body.password });',
  '    const { fullName, email, password, profession, organization, role } = req.body;',
  '    const cleanEmail = (email || "").trim().toLowerCase();',
  '',
  '    if (!fullName || !cleanEmail || !password) {',
  '      return res.status(400).json({ success: false, message: "Please provide full name, email, and password" });',
  '    }',
  '',
  '    if (!EMAIL_REGEX.test(cleanEmail)) {',
  '      return res.status(400).json({ success: false, message: "Please provide a valid email address" });',
  '    }',
  '',
  '    if (password.length < 6) {',
  '      return res.status(400).json({ success: false, message: "Password must be at least 6 characters long" });',
  '    }',
  '',
  '    const professions = ["advocate", "lawyer", "legal_researcher", "law_student", "law_firm", "other"];',
  '    if (profession && !professions.includes(profession)) {',
  '      return res.status(400).json({ success: false, message: "Please choose a valid profession." });',
  '    }',
  '',
  '    const dbReady = mongoose.connection.readyState === 1;',
  '    let user;',
  '',
  '    if (dbReady) {',
  '      user = await User.findOne({ email: cleanEmail });',
  '      if (user) {',
  '        if (!user.emailVerified) {',
  '          const otp = Math.floor(100000 + Math.random() * 900000).toString();',
  '          const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);',
  '          user.otp = otp;',
  '          user.otpExpiry = otpExpiry;',
  '          await user.save();',
  '          await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });',
  '          return res.status(200).json({ success: true, message: "OTP resent to your email. Please verify.", devOtp: process.env.NODE_ENV !== "production" ? otp : undefined });',
  '        }',
  '        return res.status(400).json({ success: false, message: "User already exists." });',
  '      }',
  '',
  '      const otp = Math.floor(100000 + Math.random() * 900000).toString();',
  '      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry',
  '',
  '      user = await User.create({ fullName: fullName.trim(), email: cleanEmail, password, profession: profession || "other", organization: String(organization || "").trim(), role: role || "user", emailVerified: false, approvalStatus: "approved", credits: 0, subscriptionStatus: "none", subscription: { plan: "Free", status: "none", startDate: null, endDate: null }, otp, otpExpiry });',
  '',
  '      const emailResult = await sendOtpEmail({ to: cleanEmail, fullName: fullName.trim(), otp });',
  '      const devFallback = emailResult.devFallback ? { devOtp: otp } : {};',
  '',
  '      return res.status(201).json({ success: true, message: "OTP sent to your email. Please verify.", ...devFallback });',
  '    }',
  '',
  '    const existingUser = findUserByEmail(cleanEmail);',
  '    if (existingUser) {',
  '      return res.status(400).json({ success: false, message: "User already exists with this email address" });',
  '    }',
  '',
  '    user = { _id: new mongoose.Types.ObjectId().toString(), fullName: fullName.trim(), email: cleanEmail, password: await hashPassword(password), role: role || "user", emailVerified: true, approvalStatus: "approved", isActive: true, profession: profession || "other", organization: String(organization || "").trim(), credits: 25, subscriptionStatus: "none", subscription: { plan: "Free", status: "none", startDate: null, endDate: null }, resetPasswordToken: "", resetPasswordExpires: null, createdAt: new Date() };',
  '    inMemoryUsers.push(user);',
  '',
  '    const token = generateToken(user._id, user.role),',
  '',
  '    return res.status(201).json({ success: true, message: "Account registered successfully", token, user: { id: user._id, _id: user._id, fullName: user.fullName, email: user.email, role: user.role, isActive: true, credits: user.credits, plan: "Free", subscription: user.subscription } });',
  '  } catch (error) {',
  '    console.error("REGISTER ERROR:", error.stack || error.message),',
  '    return res.status(500).json({ success: false, message: error.message });',
  '  }',
  '};'
].join("\n");

// Find the position of the old register function
const endMarker = "};// DEFAULT CASE CHAT WELCOME";
const endIdx = c.indexOf(endMarker);
if (endIdx === -1) {
  console.log('End marker not found');
  process.exit(1);
}

// Replace the register function
const before = c.substring(0, c.indexOf("const register = async (req, res) => {"));
const after = c.substring(c.indexOf(endMarker) + endMarker.length);

c = before + newRegister + after;
fs.writeFileSync('./controllers/authController.js', c);
console.log('Register function replaced successfully');
"