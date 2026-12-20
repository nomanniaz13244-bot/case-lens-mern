const mongoose = require('mongoose');
const LegalCase = require('../models/LegalCase');
const User = require('../models/User');
const Draft = require('../models/Draft');
const csv = require('csv-parser');
const { createWorker } = require('tesseract.js');
const { PDFParse } = require('pdf-parse');
const { Readable } = require('stream');
const { generateAIResponse } = require('../services/aiService');
const { checkCredits, deductCredits } = require('../services/creditService');

const MAX_IMPORT_ROWS = 5000;
const REQUIRED_CSV_HEADERS = ['caseTitle', 'courtName', 'summary'];

const parseCsvBuffer = (buffer) =>
  new Promise((resolve, reject) => {
    const rows = [];
    let headers = [];
    const parser = csv({
      strict: true,
      mapHeaders: ({ header }) => header.trim().replace(/^\uFEFF/, ''),
    });

    parser.on('headers', (parsedHeaders) => {
      headers = parsedHeaders;
    });
    parser.on('data', (row) => {
      if (rows.length >= MAX_IMPORT_ROWS) {
        parser.destroy(new Error(`CSV files cannot contain more than ${MAX_IMPORT_ROWS} cases.`));
        return;
      }
      rows.push(row);
    });
    parser.on('error', reject);
    parser.on('end', () => resolve({ headers, rows }));

    Readable.from([buffer]).pipe(parser);
  });

// @desc    Import legal cases from a CSV file
// @route   POST /api/admin/cases/bulk-import
// @access  Admin
const bulkImportCases = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a CSV file using the "file" field.',
      });
    }

    let parsedCsv;
    try {
      parsedCsv = await parseCsvBuffer(req.file.buffer);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: `Could not parse CSV file: ${error.message}`,
      });
    }

    const { headers, rows } = parsedCsv;
    const missingHeaders = REQUIRED_CSV_HEADERS.filter((header) => !headers.includes(header));
    if (missingHeaders.length > 0) {
      return res.status(400).json({
        success: false,
        message: `CSV is missing required columns: ${missingHeaders.join(', ')}.`,
      });
    }

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'The CSV file contains no case rows to import.',
      });
    }

    const importedCases = [];
    const seenCitations = new Set();
    const rowErrors = [];

    rows.forEach((row, index) => {
      const rowNumber = index + 2;
      const caseData = Object.fromEntries(
        Object.entries(row).map(([key, value]) => [key, value.trim()])
      );

      const missingValues = REQUIRED_CSV_HEADERS.filter((field) => !caseData[field]);
      if (missingValues.length > 0) {
        rowErrors.push(`Row ${rowNumber}: missing ${missingValues.join(', ')}.`);
        return;
      }

      const citation = caseData.citation || `PAK-BULK-${String(index + 1).padStart(5, '0')}`;
      if (seenCitations.has(citation)) {
        rowErrors.push(`Row ${rowNumber}: duplicate citation "${citation}" in the CSV.`);
        return;
      }
      seenCitations.add(citation);

      let decisionDate;
      if (caseData.decisionDate) {
        decisionDate = new Date(caseData.decisionDate);
        if (Number.isNaN(decisionDate.getTime())) {
          rowErrors.push(`Row ${rowNumber}: invalid decisionDate "${caseData.decisionDate}".`);
          return;
        }
      }

      importedCases.push({
        caseTitle: caseData.caseTitle,
        citation,
        courtName: caseData.courtName,
        judgeNames: caseData.judgeNames || '',
        decisionDate,
        caseType: caseData.caseType || 'General',
        summary: caseData.summary,
        fullText: caseData.fullText || '',
        keywords: caseData.keywords
          ? caseData.keywords.split(/[;|]/).map((keyword) => keyword.trim()).filter(Boolean)
          : [],
        verdict: caseData.verdict || '',
      });
    });

    if (rowErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'The CSV contains invalid rows. No cases were imported.',
        errors: rowErrors,
      });
    }

    const existingCases = await LegalCase.find({
      createdBy: null,
      citation: { $in: Array.from(seenCitations) },
    })
      .select('citation -_id')
      .lean();
    if (existingCases.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Some citations already exist. No cases were imported.',
        citations: existingCases.map((legalCase) => legalCase.citation),
      });
    }

    const insertedCases = await LegalCase.insertMany(importedCases);

    return res.status(201).json({
      success: true,
      message: `${insertedCases.length} legal case(s) imported successfully.`,
      count: insertedCases.length,
    });
  } catch (error) {
    console.error('Error in bulkImportCases:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A citation was added by another request during import; check the case list for partial results.',
        importedCount: error.insertedDocs?.length || error.result?.insertedCount || 0,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Server error while importing cases.',
    });
  }
};

// Extract text from an uploaded PDF, image, or plain-text file.
const extractDocumentText = async (file) => {
  const mimeType = file.mimetype || '';
  if (mimeType === 'application/pdf' || file.originalname.toLower?.().endsWith('.pdf')) {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      console.log("Extracted Text (first 100 chars):", result.text.substring(0, 100));
      return result.text || '';
    } finally {
      await parser.destroy();
    }
  }

  if (mimeType.startsWith('image/')) {
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(file.buffer);
      return result.data.text || '';
    } finally {
      await worker.terminate();
    }
  }

  return file.buffer.toString('utf8');
};

const normalizeList = (value) => {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === 'object') {
          return item.citation || item.caseTitle || item.title || item.name || JSON.stringify(item);
        }
        return String(item).trim();
      })
      .map((item) => item.replace(/^[-*\d.]+\s*/, '').trim())
      .filter((item) => item && item.toLowerCase() !== 'not available');
  }
  const asString = String(value).trim();
  if (!asString || asString.toLowerCase() === 'not available') return [];
  return asString
    .split(/\n|;/)
    .map((item) => item.trim().replace(/^[-*\d.]+\s*/, ''))
    .filter((item) => item && item.toLowerCase() !== 'not available');
};

const extractSectionMentions = (text) => {
  const source = String(text || '');
  const found = new Set();
  const patterns = [
    /\b(?:PPC|P\.P\.C\.?)\s*(?:Section|Sec\.?|S\.|u\/s)?\s*(\d+[A-Z-]*)/gi,
    /\b(?:Section|Sec\.?|u\/s)\s*(\d+[A-Z-]*(?:\s*(?:\/|,|&|and)\s*\d+[A-Z-]*)*)\s*(?:of\s+)?(?:PPC|P\.P\.C\.?)/gi,
    /\b(?:Cr\.?P\.?C\.?)\s*(?:Section|Sec\.?|S\.|u\/s)?\s*(\d+[A-Z-]*)/gi,
    /\bArticle\s+(\d+[A-Z-]*)/gi,
  ];
  patterns.forEach((regex, idx) => {
    let match;
    while ((match = regex.exec(source)) !== null) {
      const rawNums = match[1].split(/[\/,&]|and/i).map((s) => s.trim()).filter(Boolean);
      rawNums.forEach((num) => {
        if (idx <= 1) found.add(`PPC ${num}`);
        else if (idx === 2) found.add(`Cr.P.C. ${num}`);
        else found.add(`Article ${num}`);
      });
    }
  });
  return Array.from(found);
};

const extractTitleFromText = (text) => {
  const source = String(text || '');
  const lines = source.split('\n').filter((line) => line.trim().length > 0);
  for (const line of lines.slice(0, 20)) {
    const trimmed = line.trim();
    if (trimmed === trimmed.toUpperCase() && trimmed.length > 5 && trimmed.length < 200) {
      return trimmed;
    }
    if (/^(CASE TITLE|FIR| FIRST INFORMATION REPORT|WP|Cr|Cr.No|Crl\.)/i.test(trimmed)) {
      const match = trimmed.match(/^[A-Za-z\s:]+:\s*(.+)$/i);
      if (match) return match[1].trim();
      return trimmed;
    }
    if (/^\d+[\.\)]\s+[A-Z]/.test(trimmed)) {
      return trimmed;
    }
  }
  for (const line of lines.slice(0, 20)) {
    if (line.trim().length > 10 && line.trim().length < 200 && !line.trim().match(/^\d{1,2}[\.\s]/)) {
      return line.trim();
    }
  }
  return '';
};

const parseAnalysisJson = (content) => {
  const fallback = {
    summary: 'Could not analyze the case automatically.',
    facts: 'No facts extracted.',
    legalLaws: [],
    caseLaws: [],
    legalIssues: [],
    lawsApplied: [],
    precedentComparison: '',
    citation: '',
    pastCasesKeywords: [],
  };

  const rawResponse = String(content || '');
  const cleaned = rawResponse
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start === -1 || end === -1 || end <= start) {
    console.error('AI response was not valid JSON. Raw response:', rawResponse);
    return fallback;
  }

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return {
      ...fallback,
      ...parsed,
      legalLaws: normalizeList(parsed.legalLaws),
      caseLaws: normalizeList(parsed.caseLaws),
      precedentComparison: typeof parsed.precedentComparison === 'string'
        ? parsed.precedentComparison.trim()
        : String(parsed.precedentComparison || '').trim(),
    };
  } catch (error) {
    console.error('Failed to parse AI response JSON. Raw response:', rawResponse);
    console.error('AI JSON parse error:', error.message);
    return fallback;
  }
};

// @desc    Analyze uploaded legal text and create a workspace case
// @route   POST /api/workspace/create
// @access  Protected
const createWorkspaceCase = async (req, res) => {
  try {
    const { caseTitle: bodyCaseTitle, title: bodyTitle, caseText: bodyCaseText, text: bodyText, fullText: bodyFullText } = req.body || {};

    // New contract: { caseTitle, caseText } sent separately. `text`/`fullText`
    // remain accepted aliases for older clients.
    let sourceText = String(bodyCaseText || bodyText || bodyFullText || '').trim();
    if (req.file) sourceText = (await extractDocumentText(req.file)).trim();

    const rawTitle = String(bodyCaseTitle || bodyTitle || '').trim();
    console.log('CREATE CASE INPUT:', { caseTitle: rawTitle, textLen: sourceText?.length });

    // Auto-extract case title from uploaded document if not provided
    const caseTitle = rawTitle || String(extractTitleFromText(sourceText) || '').trim();
    if (!caseTitle || !sourceText) {
      return res.status(400).json({ success: false, message: 'caseTitle and caseText are required.' });
    }
    const prompt = `You are a Pakistani legal AI. Analyze the case text and output a valid JSON object with EXACTLY these keys:
{
  "summary": "Brief summary of the case",
  "citation": "Legal citation if present in text (e.g. 'PLD 2024 SC 123'), else empty string ''",
  "facts": "Detailed facts and timeline of the case",
  "legalIssues": ["Issue 1", "Issue 2"],
  "legalLaws": ["PPC 392", "PPC 397"],
  "lawsApplied": ["PPC 392", "PPC 397"],
  "caseLaws": ["PLD 2020 SC 123 - Relevant precedent summary if applicable"],
  "precedentComparison": "Short comparison of similar Pakistani cases/precedents if applicable, else empty string ''",
  "supportingContradicting": "Evidence supporting and contradicting the claims",
  "opposingArguments": "What the opposing counsel would argue",
  "strengthsWeaknesses": "Strengths and weaknesses of the current case"
}
Instructions:
- "legalLaws": MUST be a JSON array of all applicable statutory sections mentioned or directly implicated in the text (e.g., ["PPC 392", "PPC 397", "Section 497 Cr.P.C."]).
- "caseLaws": MUST be a JSON array of relevant Pakistani judgments/precedents related to the sections or issues (from the text or established Pakistani jurisprudence). If none are applicable, return [].
- "precedentComparison": Provide a short comparison of how this case aligns with or differs from similar Pakistani precedents, or "" if not applicable.
- Return ONLY the raw JSON object — no markdown \`\`\`json fences, no extra text.`;
    const userId = req.user?._id || req.user?.id;
    if (userId) {
      const creditCheck = await checkCredits(userId, 5);
      if (!creditCheck.success) {
        return res.status(402).json({
          success: false,
          message: creditCheck.message || 'Insufficient credits. Please subscribe to continue.',
        });
      }
    }

    let aiResponse = '';
    let aiSucceeded = false;
    try {
      aiResponse = await generateAIResponse(
        prompt,
        sourceText.slice(0, 12000),
        { temperature: 0.1, maxTokens: 2800, json: true }
      );
      aiSucceeded = Boolean(aiResponse);
    } catch (aiError) {
      console.error('AI analysis failed, using fallback defaults:', aiError?.message || aiError);
    }
    console.log('Raw AI Response:', aiResponse);
    const parsedData = parseAnalysisJson(aiResponse);
    console.log('PARSED DATA:', parsedData);

    const defaultIfMissing = (value, sourceFallback) =>
      String(value || '').trim() || String(sourceFallback || '').trim() || 'Not available';
    // Strings per the strict contract; tolerate an array response defensively.
    const readString = (key, sourceFallback) => {
      const value = parsedData[key];
      if (value == null) return defaultIfMissing(null, sourceFallback);
      if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean).join('\n') || defaultIfMissing(value, sourceFallback);
      return defaultIfMissing(String(value), sourceFallback);
    };

    const summary = readString('summary', sourceText.slice(0, 500) || 'Summary not available.');
    const facts = readString('facts', sourceText.slice(0, 1000) || 'No facts extracted.');
    const supportingContradicting = readString('supportingContradicting');
    const opposingArguments = readString('opposingArguments');
    const strengthsWeaknesses = readString('strengthsWeaknesses');

    const legalIssues = normalizeList(parsedData.legalIssues);
    const extractedSections = extractSectionMentions(sourceText);
    const aiLegalLaws = normalizeList(parsedData.legalLaws);
    const aiLawsApplied = normalizeList(parsedData.lawsApplied);
    const mergedLaws = Array.from(new Set([...aiLegalLaws, ...aiLawsApplied, ...extractedSections]));
    const legalLaws = mergedLaws.length ? mergedLaws : [];
    const lawsApplied = legalLaws;
    const caseLaws = Array.isArray(parsedData.caseLaws)
      ? parsedData.caseLaws
      : normalizeList(parsedData.caseLaws);
    const rawPrecedent = String(parsedData.precedentComparison || '').trim();
    const precedentComparison = rawPrecedent.toLowerCase() === 'not available' ? '' : rawPrecedent;
    const citations = caseLaws.join('; ');
    // Citation: only a user-provided citation or one the AI extracted from the
    // case text. Never a fallback string — an empty string is valid now that
    // the unique index on citation is dropped.
    const aiCitation = typeof parsedData.citation === 'string' ? parsedData.citation.trim() : '';
    const providedCitation = String(req.body?.citation || '').trim();
    const citation = providedCitation || aiCitation || '';
    const keyFacts = facts ? facts.split(/[;\n]/).map((item) => item.trim()).filter(Boolean) : [];
    const timeline = facts ? [facts] : [];

    const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchTerms = [...keyFacts, ...legalLaws, summary]
      .flatMap((value) => String(value).split(/\s+/))
      .map((value) => value.replace(/[^\w.-]/g, ''))
      .filter((value) => value.length >= 4)
      .filter((value, index, values) => values.indexOf(value.toLowerCase()) === index);
    const keywordConditions = searchTerms.slice(0, 12).flatMap((keyword) => {
      const pattern = { $regex: escapeRegex(keyword), $options: 'i' };
      return [{ caseTitle: pattern }, { summary: pattern }, { keywords: pattern }, { legalLaws: pattern }];
    });
const dbReady = mongoose.connection.readyState === 1;
    let similarCases = [];
    if (dbReady && keywordConditions.length) {
      try {
        similarCases = await LegalCase.find({ createdBy: null, $or: keywordConditions })
          .select('caseTitle citation courtName summary verdict')
          .limit(3)
          .lean();
      } catch (lookupError) {
        console.warn('Similar cases lookup skipped:', lookupError?.message || lookupError);
      }
    }
    const pastCases = similarCases.map((item) => ({
      id: item._id,
      caseTitle: item.caseTitle,
      citation: item.citation,
      courtName: item.courtName,
      summary: item.summary,
      verdict: item.verdict,
    }));

    const rawUserId = req.user?.id || req.user?._id;
    const ownerObjectId = mongoose.isValidObjectId(rawUserId) ? rawUserId : undefined;
    const VALID_COURT_TYPES = ['Supreme Court', 'High Court', 'District Court', 'Session Court', 'Other'];
    const rawCourtType = String(req.body?.courtType || '').trim();
    const courtType = VALID_COURT_TYPES.includes(rawCourtType) ? rawCourtType : 'Other';

    const casePayload = {
      caseTitle: caseTitle || 'Untitled Case',
      citation,
      courtName: String(req.body?.courtName || '').trim() || 'Pakistan',
      courtType,
      caseType: String(req.body?.caseType || '').trim() || 'AI Workspace',
      summary: summary || sourceText.slice(0, 500) || 'Summary not available.',
      fullText: sourceText,
      keywords: searchTerms.slice(0, 12),
      facts: facts || sourceText.slice(0, 1000) || 'No facts extracted.',
      keyFacts,
      timeline,
      citations,
      caseLaws: caseLaws || [],
      precedentComparison: precedentComparison || '',
      supportingContradicting,
      opposingArguments,
      strengthsWeaknesses,
      legalIssues,
      legalLaws: legalLaws || [],
      lawsApplied: lawsApplied || [],
      pastCases,
      createdBy: ownerObjectId,
      userId: ownerObjectId,
    };

    console.log('Saved fields:', { legalLaws, caseLaws, precedentComparison });

    let newCase;
    if (dbReady) {
      newCase = await LegalCase.create(casePayload);
    } else {
      newCase = {
        ...casePayload,
        _id: new mongoose.Types.ObjectId().toString(),
        createdBy: rawUserId ? String(rawUserId) : undefined,
        userId: rawUserId ? String(rawUserId) : undefined,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      if (global.memoryDB && Array.isArray(global.memoryDB.cases)) {
        global.memoryDB.cases.unshift(newCase);
      }
    }

    let updatedCredits;
    if (userId && aiSucceeded) {
      const deduction = await deductCredits(userId, 5);
      if (deduction.success) {
        updatedCredits = deduction.newCredits;
      }
    }

    const caseObj = newCase?.toObject ? newCase.toObject() : newCase;
    return res.status(201).json({
      success: true,
      message: 'Workspace case created successfully.',
      caseId: newCase._id,
      credits: updatedCredits,
      data: {
        ...caseObj,
        _id: newCase._id,
        caseTitle: newCase.caseTitle,
        credits: updatedCredits,
      },
    });
  } catch (error) {
    console.error('CREATE CASE ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Failed to create case.' });
  }
};

const createCaseWithAIAnalysis = createWorkspaceCase;

// @desc    Get a case by ID
// @route   GET /api/workspace/case/:caseId
// @access  Protected
const getCaseById = async (req, res) => {
  try {
    let legalCase = null;
    const requesterId = req.user?._id || req.user?.id;
    const isAdmin = req.user?.role === 'admin';

    if (mongoose.connection.readyState === 1) {
      if (!mongoose.isValidObjectId(req.params.caseId)) {
        return res.status(400).json({ success: false, message: 'Invalid case ID.' });
      }
      const query = isAdmin
        ? { _id: req.params.caseId }
        : {
            _id: req.params.caseId,
            $or: [
              { createdBy: null },
              { createdBy: requesterId },
              { userId: requesterId },
            ],
          };
      legalCase = await LegalCase.findOne(query).lean();
    } else if (global.memoryDB && Array.isArray(global.memoryDB.cases)) {
      legalCase = global.memoryDB.cases.find(
        (c) =>
          String(c._id) === String(req.params.caseId) &&
          (isAdmin ||
            c.createdBy == null ||
            String(c.createdBy || c.userId || '') === String(requesterId))
      ) || null;
    }
    if (!legalCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    return res.status(200).json({
      success: true,
      data: legalCase,
    });
  } catch (error) {
    console.error('getCaseById error:', error);
    if (error?.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid case ID.' });
    }
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching the case.',
    });
  }
};

// @desc    Get cases created by the logged-in user
// @route   GET /api/workspace/my-cases
// @access  Protected
const getUserCases = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    if (mongoose.connection.readyState !== 1) {
      const memCases = (global.memoryDB?.cases || []).filter(
        (c) => String(c.userId || c.createdBy || '') === String(userId)
      );
      return res.status(200).json({
        success: true,
        count: memCases.length,
        data: memCases,
      });
    }

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
      });
    }

    const cases = await LegalCase.find({
      $or: [{ userId }, { createdBy: userId }],
    })
      .sort({ createdAt: -1 })
      .lean();

    const normalizedCases = cases.map((c) => ({
      ...c,
      courtType: c.courtType || 'Other',
    }));

    return res.status(200).json({
      success: true,
      count: normalizedCases.length,
      data: normalizedCases,
    });
  } catch (error) {
    console.error('getUserCases error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching your cases.',
    });
  }
};

const getMyCases = getUserCases;

// @desc    Delete a case owned by the logged-in user
// @route   DELETE /api/cases/:id
// @access  Protected
const deleteUserCase = async (req, res) => {
  try {
    console.log('Delete Request for Case ID:', req.params.id);
    const caseId = req.params.id;
    if (!caseId) {
      return res.status(400).json({ success: false, message: 'Case id is required.' });
    }

    const requesterId = String(req.user?.id || req.user?._id || '');

    if (mongoose.connection.readyState !== 1) {
      const list = global.memoryDB?.cases || [];
      const index = list.findIndex((c) => String(c._id) === String(caseId));
      if (index === -1) {
        return res.status(404).json({ success: false, message: 'Case not found.' });
      }
      const ownerId = String(list[index].userId || list[index].createdBy || '');
      if (!requesterId || !ownerId || requesterId !== ownerId) {
        return res.status(403).json({ success: false, message: 'You can only delete your own cases.' });
      }
      list.splice(index, 1);
      return res.status(200).json({ success: true, message: 'Case deleted successfully' });
    }

    const legalCase = await LegalCase.findById(caseId).select('createdBy userId').lean();
    if (!legalCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    // Ownership guard: a user may only delete their own case.
    const ownerId = String(
      legalCase.createdBy?._id || legalCase.createdBy || legalCase.userId?._id || legalCase.userId || ''
    );
    if (!requesterId || !ownerId || requesterId !== ownerId) {
      return res.status(403).json({ success: false, message: 'You can only delete your own cases.' });
    }

    await LegalCase.findByIdAndDelete(caseId);
    console.log('Case deleted:', caseId, 'by user:', requesterId);

    return res.status(200).json({ success: true, message: 'Case deleted successfully' });
  } catch (error) {
    console.error('Delete case error:', error?.message || String(error));
    return res.status(500).json({ success: false, message: error?.message || 'Server error while deleting the case.' });
  }
};

// @desc    Update case status
// @route   PATCH /api/workspace/case/:caseId/status
// @access Protected
const updateCaseStatus = async (req, res) => {
  try {
    const caseId = req.params.caseId;
    const { status } = req.body;

    if (!caseId) {
      return res.status(400).json({ success: false, message: 'Case id is required.' });
    }
    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required.' });
    }

    const validStatuses = ['Active', 'Closed'];
    const upperStatus = String(status).trim().charAt(0).toUpperCase() + String(status).trim().slice(1).toLowerCase();
    if (!validStatuses.includes(upperStatus)) {
      return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${validStatuses.join(', ')}.` });
    }

    const legalCase = await LegalCase.findOneAndUpdate(
      { _id: caseId, userId: req.user?.id || req.user?._id },
      { status: upperStatus },
      { new: true }
    ).select('status');

    if (!legalCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    return res.status(200).json({ success: true, message: 'Case status updated.', data: legalCase });
  } catch (error) {
    console.error('Update case status error:', error?.message || String(error));
    return res.status(500).json({ success: false, message: error?.message || 'Server error while updating case status.' });
  }
};

// @desc    Add a new legal case
// @route   POST /api/admin/cases
// @access  Admin
const createCase = async (req, res) => {
  try {
    const {
      caseTitle,
      citation,
      courtName,
      judgeNames,
      decisionDate,
      caseType,
      summary,
      fullText,
      keywords,
      verdict,
    } = req.body;

    // Validate required fields
    if (!caseTitle || !courtName || !summary) {
      return res.status(400).json({
        success: false,
        message: 'Please provide caseTitle, courtName, and summary.',
      });
    }

    // Process keywords: support array or comma-separated string
    let parsedKeywords = [];
    if (Array.isArray(keywords)) {
      parsedKeywords = keywords.map((k) => (typeof k === 'string' ? k.trim() : String(k))).filter(Boolean);
    } else if (typeof keywords === 'string' && keywords.trim().length > 0) {
      parsedKeywords = keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
    }

    const newCase = await LegalCase.create({
      caseTitle: caseTitle.trim(),
      citation: citation ? citation.trim() : '',
      courtName: courtName.trim(),
      judgeNames: judgeNames ? judgeNames.trim() : '',
      decisionDate: decisionDate ? new Date(decisionDate) : undefined,
      caseType: caseType ? caseType.trim() : 'General',
      summary: summary.trim(),
      fullText: fullText ? fullText.trim() : '',
      keywords: parsedKeywords,
      verdict: verdict ? verdict.trim() : '',
    });

    return res.status(201).json({
      success: true,
      message: 'Legal case created successfully.',
      data: newCase,
    });
  } catch (error) {
    console.error('Error in createCase:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while creating case.',
    });
  }
};

// @desc    Get all legal cases
// @route   GET /api/admin/cases
// @access  Admin
const getCases = async (req, res) => {
  try {
    const cases = await LegalCase.find({ createdBy: null }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: cases.length,
      data: cases,
    });
  } catch (error) {
    console.error('Error in getCases:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching cases.',
    });
  }
};

// ─── Document Upload ────────────────────────────────────────────────────────
// POST /api/workspace/upload
// Accepts: PDF, JPG, PNG, TXT files
// Extracts text from PDFs using pdf-parse, returns extracted text.
// For images and text files, stores the file for later use.
const uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded.',
      });
    }

    let extractedText = '';
    const mimeType = req.file.mimetype || '';

    // Extract text from PDF if applicable
    if (mimeType === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf')) {
      const pdfBuffer = req.file.buffer;
      let parser = null;
      try {
        parser = new PDFParse({ data: pdfBuffer });
        const pdfData = await parser.getText();
        extractedText = (pdfData.text || '').substring(0, 12000);
      } catch (pdfError) {
        console.error('PDF text extraction error:', pdfError?.message || pdfError);
        extractedText = '';
      } finally {
        if (parser && typeof parser.destroy === 'function') {
          await parser.destroy().catch(() => {});
        }
      }
    } else if (mimeType === 'text/plain') {
      // For plain text files, the buffer is the text
      extractedText = req.file.buffer.toString('utf-8').substring(0, 12000);
    } else {
      // For images (JPG, PNG, etc.), we cannot extract text directly;
      // the user will need to provide the text manually or use OCR later.
      extractedText = '';
    }

    // Send extracted text directly in response (not nested in data object)
    if (extractedText.length > 0) {
      return res.status(200).json({
        success: true,
        text: extractedText,
        message: 'File uploaded and text extracted successfully.',
      });
    } else {
      return res.status(400).json({
        success: false,
        message: "This PDF appears to be a scanned image. Please copy-paste the text manually.",
      });
    }
  } catch (error) {
    console.error('Upload document error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while uploading the document.',
    });
  }
};

// @desc    Get admin statistics
// @route   GET /api/admin/stats
// @access  Admin (protected + role check)
const getAdminStats = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({
        success: true,
        data: {
          totalUsers: 0,
          totalCases: Array.isArray(global.memoryDB?.cases) ? global.memoryDB.cases.length : 0,
          totalDrafts: 0,
        },
      });
    }

    const safeCount = async (Model) => {
      try {
        return Model ? await Model.countDocuments() : 0;
      } catch (err) {
        console.warn('Admin stats count warning:', err?.message || err);
        return 0;
      }
    };

    const [totalUsers, totalCases, totalDrafts] = await Promise.all([
      safeCount(User),
      safeCount(LegalCase),
      safeCount(Draft),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalCases,
        totalDrafts,
      },
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching admin stats.',
    });
  }
};

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Admin (protected + role check)
const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}).select('fullName email role approvalStatus isActive credits createdAt').sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error('Get all users error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching users.',
    });
  }
};

module.exports = {
  uploadDocument,
  getAdminStats,
  getAllUsers,
  createCase,
  getCases,
  bulkImportCases,
  createCaseWithAIAnalysis,
  createWorkspaceCase,
  getUserCases,
  getMyCases,
  getCaseById,
  deleteUserCase,
  updateCaseStatus,
};
