const LegalCase = require('../models/LegalCase');
const { checkCredits, deductCredits } = require('../services/creditService');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ─── @desc    Search Pakistani court judgments (precedents) ──────────────────
// ─── @route   GET /api/case-laws/search?query=<term>&court=<SC|HIGH COURT>&year=<YYYY>&citation=<term>
// ─── @access  Public
const searchCaseLaws = async (req, res) => {
  try {
    const query = String(req.query?.query ?? req.query?.q ?? '').trim();
    const court = String(req.query?.court ?? '').trim();
    const year = String(req.query?.year ?? '').trim();
    const citationQuery = String(req.query?.citation ?? '').trim();

    console.log('Case Laws Search:', JSON.stringify({ query, court, year, citation: citationQuery }));

    const conditions = [];

    // Free-text search over the case text index; regex fallback keeps results
    // truthful even if the text index is unavailable.
    if (query) {
      let matched = null;
      try {
        matched = await LegalCase
          .find({ createdBy: null, $text: { $search: query } }, { score: { $meta: 'textScore' } })
          .sort({ score: { $meta: 'textScore' } })
          .limit(25)
          .select('caseTitle citation courtName summary facts createdAt judgmentDate')
          .lean();
        if (matched.length === 0) matched = null;
      } catch (textIndexError) {
        matched = null;
      }

      if (!matched) {
        const pattern = { $regex: escapeRegex(query), $options: 'i' };
        matched = await LegalCase
          .find({ createdBy: null, $or: [{ caseTitle: pattern }, { citation: pattern }, { summary: pattern }, { fullText: pattern }] })
          .limit(15)
          .select('caseTitle citation courtName summary facts createdAt judgmentDate')
          .lean();
      }

      // Apply the structured filters (court / year / citation) on top of the
      // text-matched set in-memory — they are narrow, secondary filters.
      let results = matched.filter((item) =>
        !court || new RegExp(escapeRegex(court), 'i').test(`${item.courtName || ''} ${item.caseTitle || ''}`)
      ).filter((item) =>
        !year || new RegExp(`(^|\\D)${year}(\\D|$)`).test(String(item.citation || '')) ||
          new Date(item.createdAt || Date.now()).getFullYear() === Number(year)
      ).filter((item) =>
        !citationQuery || new RegExp(escapeRegex(citationQuery), 'i').test(item.citation || '')
      );

      // If structured filters eliminated everything, try filter-only search so
      // the UI still reflects what the DB genuinely has.
      if (results.length === 0) {
        const dbConditions = [];
        if (court) {
          const courtPattern = { $regex: escapeRegex(court), $options: 'i' };
          dbConditions.push({ caseTitle: courtPattern }, { courtName: courtPattern });
        }
        if (citationQuery) dbConditions.push({ citation: { $regex: escapeRegex(citationQuery), $options: 'i' } });
        if (year) dbConditions.push({ citation: { $regex: `(^|\\D)${year}(\\D|$)` } });

        if (dbConditions.length > 0) {
          const filterOnly = await LegalCase.find({ createdBy: null, $and: dbConditions })
            .limit(15)
            .select('caseTitle citation courtName summary facts createdAt judgmentDate')
            .lean();
          results = filterOnly;
        }
      }

      if (matched.length === 0 && !court && !year && !citationQuery && results.length === 0) {
        results = [];
      }

      conditions.push(...results);
    } else {
      // No free-text query — filter-only search.
      const dbConditions = [];
      if (court) {
        const courtPattern = { $regex: escapeRegex(court), $options: 'i' };
        dbConditions.push({ $or: [{ caseTitle: courtPattern }, { courtName: courtPattern }] });
      }
      if (citationQuery) dbConditions.push({ citation: { $regex: escapeRegex(citationQuery), $options: 'i' } });
      if (year) dbConditions.push({ citation: { $regex: `(^|\\D)${year}(\\D|$)` } });

      const results = dbConditions.length
        ? await LegalCase.find({ createdBy: null, $and: dbConditions })
            .sort({ createdAt: -1 })
            .limit(15)
            .select('caseTitle citation courtName summary facts createdAt judgmentDate')
            .lean()
        : await LegalCase.find({ createdBy: null })
            .sort({ createdAt: -1 })
            .limit(15)
            .select('caseTitle citation courtName summary facts createdAt judgmentDate')
            .lean();
      conditions.push(...results);
    }

    console.log('Judgments Found:', conditions.length);

    return res.status(200).json({
      success: true,
      counts: { judgments: conditions.length },
      judgments: conditions,
    });
  } catch (error) {
    console.error('Case laws search error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: error?.message || 'Server error while searching case laws.',
    });
  }
};

// ─── @desc    Find precedents similar to a given case ─────────────────────────
// ─── @route   GET /api/case-laws/similar/:id
// ─── @access  Public
const getSimilarCases = async (req, res) => {
  try {
    const caseId = req.params.id;
    if (!caseId || caseId === 'undefined' || !/^[a-f\d]{24}$/i.test(caseId)) {
      return res.status(400).json({ success: false, message: 'A valid case id is required.' });
    }
    const source = await LegalCase.findOne({ _id: caseId, createdBy: null }).lean();
    if (!source) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    // Build search keywords from the case's facts, summary and laws applied.
    const sourceText = [
      source.caseTitle,
      source.summary,
      source.facts,
      Array.isArray(source.legalLaws) ? source.legalLaws.join(' ') : String(source.legalLaws || ''),
    ].filter(Boolean).join(' ');

    const commonWords = new Set([
      'the', 'and', 'was', 'were', 'that', 'this', 'with', 'from', 'have', 'has',
      'his', 'her', 'who', 'for', 'not', 'all', 'any', 'are', 'case', 'court',
      'which', 'had', 'their', 'shall', 'under', 'against', 'accused', 'section',
    ]);
    const keywords = [...new Set(
      sourceText.toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\s-]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length >= 4 && !commonWords.has(word))
    )].slice(0, 12);

    let similarCases = [];
    if (keywords.length > 0) {
      try {
        similarCases = await LegalCase
          .find({ createdBy: null, _id: { $ne: source._id }, $text: { $search: keywords.join(' ') } }, { score: { $meta: 'textScore' } })
          .sort({ score: { $meta: 'textScore' } })
          .limit(5)
          .select('caseTitle citation courtName summary facts createdAt judgmentDate')
          .lean();
      } catch (textIndexError) {
        similarCases = [];
      }

      if (similarCases.length === 0) {
        const regexConditions = keywords.flatMap((keyword) => [
          { caseTitle: { $regex: escapeRegex(keyword), $options: 'i' } },
          { summary: { $regex: escapeRegex(keyword), $options: 'i' } },
          { facts: { $regex: escapeRegex(keyword), $options: 'i' } },
        ]);
        similarCases = await LegalCase
          .find({ createdBy: null, _id: { $ne: source._id }, $or: regexConditions })
          .limit(5)
          .select('caseTitle citation courtName summary facts createdAt judgmentDate')
          .lean();
      }
    }

    console.log('Similar Cases for', source.caseTitle?.slice(0, 50), '→', similarCases.length);

    return res.status(200).json({
      success: true,
      count: similarCases.length,
      basedOnKeywords: keywords.slice(0, 8),
      similarCases,
    });
  } catch (error) {
    console.error('Similar cases error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: error?.message || 'Server error while finding similar cases.',
    });
  }
};

// ─── POST /api/case-laws/summarize ───────────────────────────────────────────
// @desc   Generate AI summary of a case by caseId
// @access Private (JWT)
const summarizeCase = async (req, res) => {
  try {
    const caseId = req.params.caseId;
    const userId = req.user?._id || req.user?.id;

    if (!caseId) {
      return res.status(400).json({ success: false, message: 'caseId parameter is required.' });
    }
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const legalCase = await LegalCase.findById(caseId);
    if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });

    // Use case fullText or fallback to summary + facts
    const sourceText = legalCase.fullText || `${legalCase.caseTitle}\n${legalCase.summary}\n${legalCase.facts || ''}`.trim();
    if (!sourceText) {
      return res.status(400).json({ success: false, message: 'No case text available for summary.' });
    }

    // Cap text length for AI
    const cappedText = sourceText.replace(/\s+/g, ' ').trim().slice(0, 12000);

    const systemPrompt =
      'You are a Pakistani legal analyst. Provide a concise summary of the case in 3-4 paragraphs. Highlight the key facts, the legal issue, the court\'s reasoning, and the outcome. Use professional Pakistani legal tone.';

    const creditCheck = await checkCredits(userId, 2);
    if (!creditCheck.success) {
      return res.status(402).json({
        success: false,
        message: creditCheck.message || 'Insufficient credits. Please subscribe to continue.',
      });
    }

    const summary = await generateAIResponse(
      systemPrompt,
      cappedText,
      { userPrompt: 'Summarize this case', temperature: 0.3, maxTokens: 800 }
    );

    const deduction = await deductCredits(userId, 2);

    return res.status(200).json({
      success: true,
      credits: deduction?.newCredits,
      data: { summary, credits: deduction?.newCredits },
    });
  } catch (error) {
    console.error('Summarize case error:', error?.message || String(error));
    return res.status(500).json({ success: false, message: 'Unable to generate summary.' });
  }
};

// ─── POST /api/case-laws/extract-principles ──────────────────────────────────
// @desc   Extract legal principles from a case by caseId
// @access Private (JWT)
const extractPrinciplesCase = async (req, res) => {
  try {
    const caseId = req.params.caseId;
    const userId = req.user?._id || req.user?.id;

    if (!caseId) {
      return res.status(400).json({ success: false, message: 'caseId parameter is required.' });
    }
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    const legalCase = await LegalCase.findById(caseId);
    if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });

    const sourceText = legalCase.fullText || `${legalCase.caseTitle}\n${legalCase.summary}\n${legalCase.facts || ''}`.trim();
    if (!sourceText) {
      return res.status(400).json({ success: false, message: 'No case text available for principles extraction.' });
    }

    // Cap text length
    const cappedText = sourceText.replace(/\s+/g, ' ').trim().slice(0, 12000);

    const systemPrompt =
      'You are a Pakistani legal analyst. Extract 5-7 key legal principles from this case text. Each principle should be a concise statement. Focus on: applicable laws/sections, legal reasoning, and the court\'s holding. Use professional Pakistani legal tone. Return as a JSON array of strings, e.g., ["Principle 1: ...", "Principle 2: ..."]. No markdown, no explanations.';

    const creditCheck = await checkCredits(userId, 1);
    if (!creditCheck.success) {
      return res.status(402).json({
        success: false,
        message: creditCheck.message || 'Insufficient credits. Please subscribe to continue.',
      });
    }

    const principlesResp = await generateAIResponse(
      systemPrompt,
      cappedText,
      { userPrompt: 'Extract legal principles', temperature: 0.2, maxTokens: 800 }
    );

    const deduction = await deductCredits(userId, 1);

    let principles = [];
    try {
      principles = JSON.parse(String(principlesResp || '[]'));
      if (!Array.isArray(principles)) principles = [String(principlesResp || '')];
    } catch {
      // Fallback: split by sentences and take first 7
      principles = String(principlesResp || '')
        .split('.')
        .filter((s) => s.trim().length > 10)
        .slice(0, 7)
        .map((s) => s.trim() + '.');
    }

    return res.status(200).json({
      success: true,
      credits: deduction?.newCredits,
      data: { principles, credits: deduction?.newCredits },
    });
  } catch (error) {
    console.error('Extract principles case error:', error?.message || String(error));
    return res.status(500).json({ success: false, message: 'Unable to extract principles.' });
  }
};

module.exports = { searchCaseLaws, getSimilarCases, summarizeCase, extractPrinciplesCase };
