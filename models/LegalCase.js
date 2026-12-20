const mongoose = require('mongoose');

const LegalCaseSchema = new mongoose.Schema(
  {
    caseTitle: {
      type: String,
      required: [true, 'Case title is required'],
      trim: true,
    },

    citation: {
      type: String,
      trim: true,
      default: '',
    },

    courtName: {
      type: String,
      required: [true, 'Court name is required'],
      trim: true,
    },

    courtType: {
      type: String,
      enum: ['Supreme Court', 'High Court', 'District Court', 'Session Court', 'Other'],
      default: 'Other',
    },

    judgeNames: {
      type: String,
      trim: true,
      default: '',
    },

    decisionDate: {
      type: Date,
    },

    caseType: {
      type: String,
      trim: true,
      default: 'General',
    },

    status: {
      type: String,
      enum: ['Active', 'Closed'],
      default: 'Active',
    },

    summary: {
      type: String,
      required: [true, 'Case summary is required'],
      trim: true,
    },

    fullText: {
      type: String,
      default: '',
      trim: true,
    },

    // Date of the court's decision (separate from the DB record timestamps)
    judgmentDate: {
      type: Date,
    },

    keywords: {
      type: [String],
      default: [],
    },

    keyFacts: {
      type: [String],
      default: [],
    },

    timeline: {
      type: [String],
      default: [],
    },

    citations: {
      type: String,
      trim: true,
      default: '',
    },

    verdict: {
      type: String,
      trim: true,
      default: '',
    },

    facts: {
      type: String,
      trim: true,
      default: '',
    },

    caseLaws: { type: [String], default: [] },
    precedentComparison: { type: String, trim: true, default: '' },
    supportingContradicting: { type: String, trim: true, default: '' },
    opposingArguments: { type: String, trim: true, default: '' },
    strengthsWeaknesses: { type: String, trim: true, default: '' },

    legalIssues: {
      type: [String],
      default: [],
    },

    lawsApplied: {
      type: [String],
      default: [],
    },

    legalLaws: {
      type: [String],
      default: [],
    },

    pastCases: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
  },
  {
    timestamps: true, // createdAt & updatedAt
  }
);

// ─── Text Index ───────────────────────────────────────────────────────────────
// Enables MongoDB full-text search across all major text fields.
// Weights control relevance ranking: higher = more relevant in results.
LegalCaseSchema.index(
  {
    caseTitle: 'text',
    citation: 'text',
    courtName: 'text',
    summary: 'text',
    fullText: 'text',
    keywords: 'text',
  },
  {
    weights: {
      caseTitle: 10,
      keywords: 8,
      citation: 6,
      courtName: 4,
      summary: 3,
      fullText: 1,
    },
    name: 'legal_case_text_index',
  }
);

module.exports = mongoose.model('LegalCase', LegalCaseSchema);
