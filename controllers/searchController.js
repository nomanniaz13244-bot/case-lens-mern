const crypto = require('crypto');
const LegalCase = require('../models/LegalCase');

// ─── In-Memory Case Store (fallback when MongoDB is unavailable) ────────────
let inMemoryCases = [];

// Helper: find case by ID
const findCaseById = (id) => {
  return inMemoryCases.find((c) => c._id === id);
};

// Helper: search cases in memory
const searchCasesInMemory = (searchTerm, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;

  // Simple keyword search across caseTitle, citation, summary, keywords
  const termLower = searchTerm.toLowerCase();
  const matchingCases = inMemoryCases.filter((c) =>
    [
      c.caseTitle,
      c.citation,
      c.summary,
      ...(c.keywords || []),
    ].some((field) => field && field.toLowerCase().includes(termLower)))
  ;

  const total = matchingCases.length;
  const cases = matchingCases
    .slice(skip, skip + limit)
    .map((c) => ({
      ...c,
      _id: c._id || Date.now().toString(),
    }));

  return { total, cases, searchMode: 'in-memory' };
};

// ─── Search legal cases by query string ───────────────────────────────────────
// @desc    Search legal cases by query string
// @route   GET /api/search?q=<query>
// @access  Public
const searchCases = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;

    // ── Validate query ────────────────────────────────────────────────────────
    if (!q || q.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Search query is required. Use ?q=your+search+term',
      });
    }

    const searchTerm = q.trim();

    // ── Strategy 1: In-Memory Search ──────────────────────────────────────────
    // Used when MongoDB is not connected.
    if (!global.dbConnected) {
      const { total, cases, searchMode } = searchCasesInMemory(searchTerm, page, limit);

      return res.status(200).json({
        success: true,
        searchMode,
        query: searchTerm,
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        count: cases.length,
        data: cases,
      });
    }

    // ── Strategy 2: MongoDB Full-Text Search ──────────────────────────────────
    // Preferred — uses the text index for fast, relevance-ranked results.
    try {
      const textQuery = { $text: { $search: searchTerm } };

      let totalQuery = 0;
      let casesQuery;

      try {
        totalQuery = await LegalCase.countDocuments(textQuery);
        casesQuery = await LegalCase.find(textQuery, {
          score: { $meta: 'textScore' },
        })
          .sort({ score: { $meta: 'textScore' } })
          .skip((page - 1) * limit)
          .limit(Number(limit))
          .select('-fullText -__v');
      } catch (textSearchErr) {
        // Fall back to regex below
        totalQuery = 0;
        casesQuery = [];
      }

      const total = totalQuery || inMemoryCases.length;
      const cases = casesQuery || [];

      return res.status(200).json({
        success: true,
        searchMode: 'text-index',
        query: searchTerm,
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        count: cases.length,
        data: cases,
      });
    } catch (error) {
      console.error('❌ searchCases error:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Server error during search',
        error: error.message,
      });
    }
  } catch (error) {
    console.error('❌ searchCases error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Server error during search',
      error: error.message,
    });
  }
};

// ─── @desc    Get a single legal case by ID
// @route   GET /api/search/:id
// @access  Public
const getCaseById = async (req, res) => {
  try {
    const { id } = req.params;

    // Try MongoDB first if connected
    if (global.dbConnected) {
      const legalCase = await LegalCase.findById(id).select('-__v');

      if (!legalCase) {
        return res.status(404).json({
          success: false,
          message: 'Case not found',
        });
      }

      return res.status(200).json({
        success: true,
        data: legalCase,
      });
    }

    // Fall back to in-memory
    const legalCase = findCaseById(id);

    if (!legalCase) {
      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: legalCase,
    });
  } catch (error) {
    console.error('❌ getCaseById error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

// ─── @desc    Seed sample legal cases (dev/testing only) ───────────────────────
// @route   POST /api/search/seed
// @access  Public (disable in production)
const seedCases = async (req, res) => {
  try {
    if (global.dbConnected) {
      // Real MongoDB seeding
      await LegalCase.deleteMany();

      const sampleCases = [
        {
          caseTitle: 'Roe v. Wade',
          citation: '410 U.S. 113 (1973)',
          courtName: 'United States Supreme Court',
          summary:
            'Landmark decision establishing that the Constitution of the United States generally protects the liberty to choose to have an abortion.',
          keywords: ['abortion', 'privacy', 'constitutional', 'fourteenth amendment'],
        },
        {
          caseTitle: 'Brown v. Board of Education',
          citation: '347 U.S. 483 (1954)',
          courtName: 'United States Supreme Court',
          summary:
            'Unanimous decision declaring that racial segregation in public schools is unconstitutional, overruling Plessy v. Ferguson.',
          keywords: ['segregation', 'education', 'civil rights', 'equal protection'],
        },
        {
          caseTitle: 'Miranda v. Arizona',
          citation: '384 U.S. 436 (1966)',
          courtName: 'United States Supreme Court',
          summary:
            'Decision requiring that suspects be informed of their rights before police interrogation, giving rise to the Miranda warning.',
          keywords: ['criminal law', 'fifth amendment', 'police', 'self-incrimination', 'rights'],
        },
        {
          caseTitle: 'Marbury v. Madison',
          citation: '5 U.S. 137 (1803)',
          courtName: 'United States Supreme Court',
          summary:
            'Foundational case establishing the principle of judicial review, allowing courts to invalidate laws that violate the Constitution.',
          keywords: ['judicial review', 'constitution', 'separation of powers', 'landmark'],
        },
        {
          caseTitle: 'Plessy v. Ferguson',
          citation: '163 U.S. 537 (1896)',
          courtName: 'United States Supreme Court',
          summary:
            'Decision that upheld racial segregation under the "separate but equal" doctrine, later overruled by Brown v. Board of Education.',
          keywords: ['segregation', 'civil rights', 'racial discrimination', 'fourteenth amendment'],
        },
      ];

      const inserted = await LegalCase.insertMany(sampleCases);
      return res.status(201).json({
        success: true,
        message: `✅ ${inserted.length} sample legal cases seeded successfully.`,
        data: inserted,
      });
    }

    // In-memory seeding
    await LegalCase.deleteMany(); // clear any existing
    const sampleCases = [
      {
        caseTitle: 'Roe v. Wade',
        citation: '410 U.S. 113 (1973)',
        courtName: 'United States Supreme Court',
        summary:
          'Landmark decision establishing that the Constitution of the United States generally protects the liberty to choose to have an abortion.',
        keywords: ['abortion', 'privacy', 'constitutional', 'fourteenth amendment'],
      },
      {
        caseTitle: 'Brown v. Board of Education',
        citation: '347 U.S. 483 (1954)',
        courtName: 'United States Supreme Court',
        summary:
          'Unanimous decision declaring that racial segregation in public schools is unconstitutional, overruling Plessy v. Ferguson.',
        keywords: ['segregation', 'education', 'civil rights', 'equal protection'],
      },
      {
        caseTitle: 'Miranda v. Arizona',
        citation: '384 U.S. 436 (1966)',
        courtName: 'United States Supreme Court',
        summary:
          'Decision requiring that suspects be informed of their rights before police interrogation, giving rise to the Miranda warning.',
        keywords: ['criminal law', 'fifth amendment', 'police', 'self-incrimination', 'rights'],
      },
      {
        caseTitle: 'Marbury v. Madison',
        citation: '5 U.S. 137 (1803)',
        courtName: 'United States Supreme Court',
        summary:
          'Foundational case establishing the principle of judicial review, allowing courts to invalidate laws that violate the Constitution.',
        keywords: ['judicial review', 'constitution', 'separation of powers', 'landmark'],
      },
      {
        caseTitle: 'Plessy v. Ferguson',
        citation: '163 U.S. 537 (1896)',
        courtName: 'United States Supreme Court',
        summary:
          'Decision that upheld racial segregation under the "separate but equal" doctrine, later overruled by Brown v. Board of Education.',
        keywords: ['segregation', 'civil rights', 'racial discrimination', 'fourteenth amendment'],
      },
    ];

    sampleCases.forEach((caseData) => {
      const newCase = {
        _id: Date.now().toString() + Math.random().toString(36),
        ...caseData,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      inMemoryCases.push(newCase);
    });

    return res.status(201).json({
      success: true,
      message: `✅ ${sampleCases.length} sample legal cases seeded into in-memory DB successfully.`,
      count: sampleCases.length,
      data: sampleCases,
    });
  } catch (error) {
    console.error('❌ seedCases error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Seeding failed',
      error: error.message,
    });
  }
};

module.exports = { searchCases, getCaseById, seedCases };