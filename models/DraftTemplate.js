const mongoose = require('mongoose');

const draftTemplateSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', trim: true, maxlength: 300 },
  scaffold: { type: String, required: true, trim: true, maxlength: 12000 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('DraftTemplate', draftTemplateSchema);
