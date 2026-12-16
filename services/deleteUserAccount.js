const User = require('../models/User');
const LegalCase = require('../models/LegalCase');
const Draft = require('../models/Draft');
const ChatSession = require('../models/ChatSession');

const deleteUserAccount = async (userId) => {
  const user = await User.findById(userId).select('fullName email');
  if (!user) return null;

  await Promise.all([
    LegalCase.deleteMany({ createdBy: user._id }),
    Draft.deleteMany({ userId: user._id }),
    ChatSession.deleteMany({ userId: user._id }),
  ]);
  await user.deleteOne();
  return user;
};

module.exports = deleteUserAccount;
