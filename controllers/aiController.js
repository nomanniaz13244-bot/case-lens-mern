const mongoose = require('mongoose');
const LegalCase = require('../models/LegalCase');
const ChatSession = require('../models/ChatSession');
// const { MAX_MESSAGES_PER_SESSION } = require('./chatSessionController');
const { generateAIResponse } = require('../services/aiService');
const { checkCredits, deductCredits } = require('../services/creditService');

const CREDIT_COSTS = {
  chat: 1,
  caseAnalysis: 5,
  drafting: 3,
  summary: 2,
  explain: 1,
  dictionaryAI: 1,
};

// ─── In-Memory Case Store (fallback when MongoDB is unavailable) ────────────
let inMemoryCases = [];

// Helper: find case by ID in memory
const findCaseByIdInMemory = (id) => {
  return inMemoryCases.find((c) => c._id === id);
};

// Helper: escape regex special characters
const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Helper: search cases in memory
const searchCasesInMemory = (queryOrKeywords) => {
  const rawTerm = Array.isArray(queryOrKeywords)
    ? queryOrKeywords.join(' ').trim()
    : String(queryOrKeywords || '').trim();
  if (!rawTerm) return [];

  const searchRegex = new RegExp(escapeRegex(rawTerm), 'i');
  const pool = [
    ...inMemoryCases,
    ...(Array.isArray(global.memoryDB?.cases) ? global.memoryDB.cases : []),
  ];

  return pool
    .filter((c) => {
      if (!c || !c.caseTitle) return false;
      const legalLawsText = Array.isArray(c.legalLaws)
        ? c.legalLaws.join(' ')
        : String(c.legalLaws || '');
      const keywordsText = Array.isArray(c.keywords)
        ? c.keywords.join(' ')
        : String(c.keywords || '');
      const fields = [
        c.caseTitle,
        c.summary,
        c.facts,
        legalLawsText,
        c.citation,
        keywordsText,
      ];
      return fields.some((field) => field && searchRegex.test(String(field)));
    })
    .slice(0, 5);
};

// Mock ChatSession model for in-memory fallback (stored in memory)
const inMemoryChatSession = {
  findOne: async (filter) => {
    if (filter?.userId && filter?.caseId) {
      return {
        _id: Date.now().toString(),
        userId: filter.userId,
        caseId: filter.caseId,
        title: 'New Chat',
        messages: [],
      };
    }
    return null;
  },
  create: async (data) => {
    const session = {
      _id: Date.now().toString(),
      userId: data.userId,
      caseId: data.caseId,
      title: data.title || 'New Chat',
      messages: [],
    };
    inMemoryCases.push(session); // reuse inMemoryCases as session store
    return session;
  },
  find: () => [],
  findById: () => null,
};

// ─── chatWithAI ────────────────────────────────────────────────────────────

// Real implementation uses MongoDB LegalCase search + AI. Fallback uses in-memory.

const NO_CASES_DISCLAIMER =
  'Note: I could not find specific cases in the database, but based on general Pakistani law:';

const chatWithAI = async (req, res) => {
  try {
    const raw =
      req.body?.message ?? req.body?.question ?? req.body?.prompt ?? req.body?.query ?? '';
    const message = String(raw).trim();

    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'A message is required to process the AI request.',
      });
    }

    if (message.length > 4000) {
      return res.status(400).json({
        success: false,
        message: 'The message is too long. Please limit it to 4000 characters.',
      });
    }

    // Too-short input — ask for a complete question (allow 3+ char terms like "bail")
    if (message.length < 3) {
      return res.status(200).json({
        success: true,
        data: {
          question: message,
          answer: 'Please ask a complete question so I can search the case repository effectively.',
          citedCases: [],
        },
      });
    }

    const userId = req.user?._id || req.user?.id;
    if (userId) {
      const creditCheck = await checkCredits(userId, CREDIT_COSTS.chat);
      if (!creditCheck.success) {
        return res.status(402).json({
          success: false,
          message: creditCheck.message || 'Insufficient credits. Please subscribe to continue.',
        });
      }
    }

    // ── 1. Search MongoDB using keywords & case-insensitive Regex ────────────
    const stopWords = new Set(['what', 'when', 'where', 'which', 'with', 'from', 'that', 'this', 'have', 'does', 'under', 'about', 'into', 'your', 'please', 'explain', 'define', 'how']);
    const effectiveKeywords = message
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^\w.-]/g, ''))
      .filter((w) => w.length >= 3 && !stopWords.has(w))
      .slice(0, 8);

    const searchRegex = new RegExp(escapeRegex(message), 'i');
    const isDbConnected = Boolean(global.dbConnected || mongoose.connection.readyState === 1);
    let relevantCases = [];

    if (isDbConnected) {
      try {
        const keywordRegexes = (effectiveKeywords.length ? effectiveKeywords : [message]).flatMap((keyword) => {
          const pattern = { $regex: escapeRegex(keyword), $options: 'i' };
          return [
            { caseTitle: pattern },
            { summary: pattern },
            { facts: pattern },
            { legalLaws: pattern },
          ];
        });
        relevantCases = await LegalCase.find({
          createdBy: null,
          $or: [
            { caseTitle: searchRegex },
            { summary: searchRegex },
            { facts: searchRegex },
            { legalLaws: searchRegex },
            ...keywordRegexes,
          ],
        })
          .limit(5)
          .lean();
      } catch (dbError) {
        console.error('MongoDB case search error, falling back to in-memory:', dbError?.message || String(dbError));
        relevantCases = [];
      }
    }

    // ── 2. Fall back to inMemoryCases if MongoDB returned nothing ─────────────
    if (relevantCases.length === 0) {
      relevantCases = searchCasesInMemory(message);
    }

    console.log('Found Cases:', relevantCases.length);

    const persistChatSession = async (answerText, cited = []) => {
      if (!isDbConnected || !userId) return req.body?.sessionId || null;
      try {
        let session = null;
        if (req.body?.sessionId && mongoose.isValidObjectId(req.body.sessionId)) {
          session = await ChatSession.findOne({ _id: req.body.sessionId, userId });
        }
        if (!session) {
          session = await ChatSession.create({
            userId,
            title: message.slice(0, 80) || 'New Chat',
            messages: [],
          });
        } else if (!session.title || session.title === 'New Chat') {
          session.title = message.slice(0, 80);
        }
        session.messages.push({ role: 'user', text: message, createdAt: new Date() });
        session.messages.push({
          role: 'assistant',
          text: answerText,
          citedCases: Array.isArray(cited) ? cited : [],
          createdAt: new Date(),
        });
        await session.save();
        return session._id;
      } catch (sessionError) {
        console.error('Persist chat session error:', sessionError?.message || String(sessionError));
        return req.body?.sessionId || null;
      }
    };

    // ── 3A. No cases found: answer using general Pakistani law with disclaimer
    if (relevantCases.length === 0) {
      const generalPrompt =
        'You are a Pakistani legal AI assistant. No matching cases were found in the local database for the user\'s query. ' +
        'Answer the user\'s question using your general knowledge of Pakistani law. If the question is not about law, politely refuse and explain you only assist with Pakistani legal matters. ' +
        'You MUST begin your response with this exact disclaimer: "' + NO_CASES_DISCLAIMER + '" ' +
        'Always format responses with Markdown. Use headings for sections, bullet points for lists, bold for key terms. Keep responses structured and concise.';

      let answer = await generateAIResponse(
        generalPrompt,
        'No specific matching cases were found in the database. Use general Pakistani law.',
        { userPrompt: message, temperature: 0.2, maxTokens: 1000 }
      );

      if (!answer.toLowerCase().includes('could not find specific cases in the database')) {
        answer = NO_CASES_DISCLAIMER + '\n\n' + answer;
      }

      const deduction = userId ? await deductCredits(userId, CREDIT_COSTS.chat) : null;
      const updatedCredits = deduction?.success ? deduction.newCredits : undefined;
      const sessionId = await persistChatSession(answer, []);

      return res.status(200).json({
        success: true,
        credits: updatedCredits,
        data: {
          sessionId,
          question: message,
          answer,
          citedCases: [],
          credits: updatedCredits,
        },
      });
    }

    // ── 3B. Cases found: answer ONLY from those cases ────────────────────────
    const cleanField = (value, max) =>
      String(value || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);

    const citedCases = relevantCases.map((legalCase, index) => ({
      _id: legalCase._id,
      caseTitle: legalCase.caseTitle,
      citation: legalCase.citation,
      courtName: legalCase.courtName,
      summary: cleanField(legalCase.summary, 1500),
      reference: `[${index + 1}]`,
    }));

    const contextString = relevantCases
      .map((legalCase, index) => {
        const laws = Array.isArray(legalCase.legalLaws) && legalCase.legalLaws.length
          ? legalCase.legalLaws
          : (legalCase.lawsApplied || []);
        return [
          `[${index + 1}] Title: ${cleanField(legalCase.caseTitle, 200)}`,
          legalCase.citation ? `Citation: ${cleanField(legalCase.citation, 120)}` : null,
          legalCase.courtName ? `Court: ${cleanField(legalCase.courtName, 120)}` : null,
          `Summary: ${cleanField(legalCase.summary, 1200) || 'Not available'}`,
          legalCase.facts ? `Facts: ${cleanField(legalCase.facts, 1000)}` : null,
          laws.length ? `Legal Laws: ${cleanField(laws.join(', '), 500)}` : null,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');

    console.log('Context sent to AI:\n', contextString);

    const caseOnlyPrompt =
      'You are a legal AI assistant. You MUST answer the user\'s question using ONLY the cases provided in the Context below. ' +
      'Do NOT use your general knowledge or any external case law. Only cite the cases provided in the context. ' +
      'Summarize the relevant points from these cases and reference them by their [number] or citation. ' +
      'Always format responses with Markdown. Use headings for sections, bullet points for lists, bold for key terms. Keep responses structured and concise.';

    const answer = await generateAIResponse(
      caseOnlyPrompt,
      contextString,
      { userPrompt: message, temperature: 0.2, maxTokens: 1000 }
    );

    // Consistency guarantee
    const refused = answer.toLowerCase().includes('could not find any relevant cases');
    const refusedCitedCases = refused ? [] : citedCases;

    const deduction = userId ? await deductCredits(userId, CREDIT_COSTS.chat) : null;
    const updatedCredits = deduction?.success ? deduction.newCredits : undefined;
    const sessionId = await persistChatSession(answer, refusedCitedCases);

    return res.status(200).json({
      success: true,
      credits: updatedCredits,
      data: {
        sessionId,
        question: message,
        answer,
        citedCases: refusedCitedCases,
        credits: updatedCredits,
      },
    });
  } catch (error) {
    console.error('AI provider error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: error?.message || 'Server error while processing the AI request.',
    });
  }
  
  // ── Legal Term Query Handling (e.g. "murder?", "bail?", "habeas corpus?") ────
  const legalTermPatterns = [
    /^murder\??$/i,
    /^bail\??$/i,
    /^habeas corpus\??$/i,
    /^custody\??$/i,
    /^sentence\??$/i,
    /^ bail\s/i,
    /^ what is /i,
  ];
  const isLegalTermQuery =
    legalTermPatterns.some((pat) => pat.test(message)) ||
    /^\w+\?$/.test(message) &&
    message.trim().split(' ').length <= 2;
  
  if (isLegalTermQuery) {
    // Extract the key term (first word before ? or spaces)
    const term = message.replace(/[\?\s].*/, '').trim();
  
    // --- Step 1: Run 3 parallel searches: Statute + LegalTerm + LegalCase ---
    const [statutes, terms, cases] = await Promise.all([
      Statute.find({
        $or: [
          { sectionNumber: new RegExp('^' + term + '$', 'i') },
          { actName: new RegExp('^' + term + '$', 'i') },
          { title: new RegExp('^' + term + '$', 'i') },
          { sectionText: new RegExp(term, 'i') },
          { keywords: new RegExp(term, 'i') },
        ],
      }).limit(5).lean(),
      mongoose.models.LegalTerm ?
        LegalTerm.find({
          $or: [
            { term: new RegExp('^' + term + '$', 'i') },
            { englishDefinition: new RegExp(term, 'i') },
          ],
        }).limit(3).lean()
      : [],
      LegalCase.find({
        $or: [
          { caseTitle: new RegExp(term, 'i') },
          { summary: new RegExp(term, 'i') },
          { facts: new RegExp(term, 'i') },
          { legalLaws: new RegExp(term, 'i') },
        ],
      }).limit(3).lean(),
    ]);
  
    console.log('Statutes for query:', statutes.length, 'Terms:', terms.length, 'Cases:', cases.length);
  
    // --- Build context string combining all three (label each section) ---
    const statuteContext = statutes.length > 0
      ? 'STATUTES:\n' + statutes.slice(0, 3).map(s => 'Section: ' + (s.sectionNumber || '—') + ' | ' + (s.actName || s.title || '—') + ' | Preview: ' + String(s.sectionText || s.title || '').substring(0, 150) + (String(s.sectionText || s.title || '').length > 150 ? '…' : '')).join('\n') : 'STATUTES: No statutes found.';
  
    const termContext = terms.length > 0
      ? 'LEGAL TERMS:\n' + terms.map(t => 'Term: ' + (t.term || '—') + ' | Definition: ' + (t.englishDefinition || '').substring(0, 100) + (String(t.englishDefinition || '').length > 100 ? '…' : '')).join('\n') : 'LEGAL TERMS: No legal terms found.';
  
    const caseContext = cases.length > 0
      ? 'CASE LAW:\n' + cases.map(c => formatCaseCitation(c)).join('\n | ') : 'CASE LAW: No cases found.';
  
    const combinedContext = [statuteContext, termContext, caseContext].filter(Boolean).join('\n\n');
  
    // --- Step 2: System prompt with definition-first order ---
    const systemPrompt =
      'For any legal term/concept query (murder, bail, theft, etc.), respond in this order:\n\n' +
      '1. **Legal Definition** — 2-4 lines using STATUTES/LEGAL TERMS context, citing the exact section (e.g., "Murder (Qatl-e-Amd) is defined under Section 300 PPC as Qatl-e-Amd, the intentional killing of another human being."). If definition not in context, say "Definition not available in repository" — do not invent.\n\n' +
      '2. **Applicable Sections** — bullet list (PPC 300, 302, CrPC 497 if bail). If none in context, say "No specific sections found in repository."\n\n' +
      '3. **Punishment** — e.g., "Death or life imprisonment under Section 302 PPC". Keep to 2-3 lines. If not in context, say "Punishment details not available in repository."\n\n' +
      '4. **Relevant Case Law** — up to 3 cases from CASE LAW context with citation, court, year and verdict. If a citation is not available in repository, write "Citation: not available in repository". Do NOT use internal IDs like PAK-0340 as citations. Use the case context provided.\n\n' +
      'CONTEXT PROVIDED BELOW:\n' + combinedContext + '\n\n' +
      'INSTRUCTION: Follow the exact order 1)-4) above. Do not skip any section. Do not return raw markdown symbols like ** or ### as plain text — render them as headings/bullets';
  
    // --- Step 3: Generate AI response with context ---
    const answer = await generateAIResponse(systemPrompt, combinedContext, {
      userPrompt: message,
      temperature: 0.2,
      maxTokens: 1000,
    });
  
    return res.status(200).json({
      success: true,
      data: { question: message, answer, citedCases: cases },
    });
  }
  
}
;
// DEFAULT CASE CHAT WELCOME
const DEFAULT_CASE_CHAT_WELCOME = [
  { role: 'ai', text: 'Hello! I have analyzed this case. What would you like to know?' },
];

// caseSpecificChat - simplified for in-memory fallback
const caseSpecificChat = async (req, res) => {
  try {
    const { caseId, question } = req.body;

    if (!caseId || !String(question || '').trim()) {
      return res.status(400).json({ success: false, message: 'caseId and question are required.' });
    }

    // Try real MongoDB first
    if (global.dbConnected) {
      const legalCase = await LegalCase.findById(caseId);
      if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });

      const laws = Array.isArray(legalCase.legalLaws) && legalCase.legalLaws.length
        ? legalCase.legalLaws
        : (legalCase.lawsApplied || []);

      const cap = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
      const context = [
        `Title: ${cap(legalCase.caseTitle, 200)}`,
        `Summary: ${cap(legalCase.summary, 2000) || 'Not available'}`,
        `Facts: ${cap(legalCase.facts, 4000) || 'Not available'}`,
        `Legal Laws: ${cap((laws || []).join(', '), 1500) || 'Not available'}`,
        `Full Text (excerpt): ${cap(legalCase.fullText, 12000) || 'Not available'}`,
        `Verdict: ${cap(legalCase.verdict, 1500)}`,
      ].join('\n');

      const answer = await generateAIResponse(
        'You are a Pakistani legal assistant for this specific case. Answer based ONLY on the provided context. If you don\'t know, say so — do not use general knowledge, external case databases, or information from other cases. CRITICAL: Format your response using Markdown. Use **bold** for key terms, ### for headings, and - for bullet points. Do NOT return plain text.',
        context,
        { userPrompt: String(question).trim(), temperature: 0.2, maxTokens: 1000 }
      );

      // Save to ChatSession with isStarred: false
      const userId = req.user?._id || req.user?.id;
      if (userId) {
        try {
          let session = await ChatSession.findOne({ userId, caseId });
          if (!session) {
            session = await ChatSession.create({
              userId,
              caseId,
              title: legalCase?.caseTitle || 'Case Chat',
            });
          }

          session.messages.push({
            role: 'user',
            text: question,
            isStarred: false,
            createdAt: new Date(),
          });

          session.messages.push({
            role: 'ai',
            text: answer,
            isStarred: false,
            createdAt: new Date(),
          });

          await session.save();
        } catch (saveError) {
          console.error('Error saving chat session:', saveError?.message || String(saveError));
        }
      }

      return res.status(200).json({ success: true, data: { answer } });
    }

    // Fallback: search in-memory cases
    const legalCase = findCaseByIdInMemory(caseId);
    if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });
    if (legalCase.createdBy && String(legalCase.createdBy) !== String(userId)) return res.status(404).json({ success: false, message: 'Case not found.' });

    const laws = legalCase.lawsApplied || legalCase.lawsApplied || [];

    const context = [
      `Title: ${legalCase.caseTitle}`,
      `Summary: ${legalCase.summary || 'Not available'}`,
      `Facts: ${legalCase.facts || 'Not available'}`,
      `Legal Laws: ${(laws || []).join(', ') || 'Not available'}`,
    ].join('\n');

    const answer = await generateAIResponse(
      'You are a Pakistani legal assistant. Answer based ONLY on this case data. If you don\'t know, say so — do not use general knowledge, external case databases, or information from other cases.',
      context,
      { userPrompt: String(question).trim(), temperature: 0.2, maxTokens: 1000 }
    );

    // In-memory fallback: save to mock session
    try {
      const mockSession = await inMemoryChatSession.findOne({ userId: req.user?._id, caseId });
      if (mockSession) {
        mockSession.messages.push({
          role: 'user',
          text: question,
          isStarred: false,
        });
        mockSession.messages.push({
          role: 'ai',
          text: answer,
          isStarred: false,
        });
      }
    } catch (e) {
      console.error('In-memory save error:', e);
    }

    return res.status(200).json({ success: true, data: { answer } });
  } catch (error) {
    console.error('AI provider error (fallback):', error?.message || String(error));
    return res.status(500).json({ success: false, message: error.message || 'Unable to answer the case question.' });
  }
};

// simpleCaseChat - simplified for in-memory fallback
const simpleCaseChat = async (req, res) => {
  try {
    const { caseId, question } = req.body;

    if (!caseId || !String(question || '').trim()) {
      return res.status(400).json({ success: false, message: 'caseId and question are required.' });
    }

    // Try real MongoDB first
    if (global.dbConnected) {
      const legalCase = await LegalCase.findById(caseId);
      if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });

      const laws = Array.isArray(legalCase.legalLaws) && legalCase.legalLaws.length
        ? legalCase.lawsApplied
        : (legalCase.lawsApplied || []);

      const strictPrompt =
        'You are a legal assistant. Answer the user\'s question based ONLY on this case data: ' +
        'Title: ' + legalCase.caseTitle + ', Facts: ' + legalCase.facts + ', Summary: ' + legalCase.summary + ', Laws: ' + (laws || []).join(', ') + '. If the answer is not in the data, say \'I cannot find this in the case.\'';

      const answer = await generateAIResponse(
        strictPrompt,
        '',
        { userPrompt: String(question).trim(), temperature: 0.2, maxTokens: 600 }
      );

      return res.status(200).json({ success: true, data: { answer } });
    }

    // Fallback: search in-memory cases
    const legalCase = findCaseByIdInMemory(caseId);
    if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });

    const laws = legalCase.lawsApplied || legalCase.lawsApplied || [];

    const strictPrompt =
      'You are a legal assistant. Answer the user\'s question based ONLY on this case data: ' +
      'Title: ' + legalCase.caseTitle + ', Facts: ' + legalCase.facts + ', Summary: ' + legalCase.summary + ', Laws: ' + (laws || []).join(', ') + '. If the answer is not in the data, say \'I cannot find this in the case.\'';

      const answer = await generateAIResponse(
      strictPrompt,
      '',
      { userPrompt: String(question).trim(), temperature: 0.2, maxTokens: 600 }
    );

      return res.status(200).json({ success: true, data: { answer } });
  } catch (error) {
    console.error('Simple case chat error (fallback):', error?.message || String(error));
    return res.status(500).json({ success: false, message: error.message || 'Unable to answer the case question.' });
  }
};

// explainLaw - simplified for fallback
const explainLaw = async (req, res) => {
  try {
    const text = String(req.body?.text ?? '').trim();
    const instruction = String(req.body?.instruction ?? '').trim();

    if (!text) {
      return res.status(400).json({
        success: false,
        message: 'The section or judgment text is required.',
      });
    }
    if (text.length > 20000) {
      return res.status(400).json({
        success: false,
        message: 'The provided text is too long. Limit it to 20000 characters.',
      });
    }

    // For fallback, just return a simple explanation based on the text
    const cappedText = text.replace(/\s+/g, ' ').trim().slice(0, 12000);

    // Simple fallback: return first 200 chars as "explanation"
    const simpleExplanation = cappedText.substring(0, 200) + (cappedText.length > 200 ? '...' : '');

    return res.status(200).json({ success: true, data: { answer: simpleExplanation } });
  } catch (error) {
    console.error('Explain law error (fallback):', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: error?.message || 'Unable to explain the provided legal text.',
    });
  }
};

// defineTerm - simplified for fallback (without AI)
const defineTerm = async (req, res) => {
  try {
    const rawTerm = String(req.body?.term ?? req.body?.query ?? '').trim();

    if (!rawTerm) {
      return res.status(400).json({
        success: false,
        message: 'A legal term is required.',
      });
    }

    if (rawTerm.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'The term is too long. Please limit it to 120 characters.',
      });
    }

    // Fallback: return a basic term definition from a small in-memory dictionary
    const termDict = {
      'constitution': {
        englishDefinition: 'The fundamental principles of a state, defining the powers and duties of the government and guaranteeing certain rights to the people.',
        urduExplanation: 'The Constitution of Pakistan, 1973 defines the federation and its provinces.',
        example: 'The Constitution of Pakistan, 1973 defines the federation and its provinces.',
      },
      'bail': {
        englishDefinition: 'The temporary release of an accused person in a criminal case, sometimes upon condition that a sum of money (bail) is deposited.',
        urduExplanation: 'The judge granted bail to the accused after he submitted surety of Rs. 10,000.',
        example: 'The judge granted bail to the accused after he submitted surety of Rs. 10,000.',
      },
    };

    const termLower = rawTerm.toLowerCase();
    let definition;

    if (termLower in termDict) {
      definition = termDict[termLower];
    } else {
      // Generic fallback
      definition = {
        englishDefinition: 'The legal term "' + rawTerm + '" relates to principles of Pakistani law. For a detailed definition, please consult the full text or a legal expert.',
        urduExplanation: 'Lawai terim "' + rawTerm + '" ka poora vishleshan ke liye mukhtasar mashwarah ye hai ke aap law mawsooah ya kisi legal expert se mutala karen.',
        example: 'Example usage of "' + rawTerm + '" in a legal context.',
      };
    }

    return res.status(200).json({
      success: true,
      source: 'fallback-dictionary',
      data: {
        term: rawTerm,
        ...definition,
        category: 'General',
        relatedTerms: [],
        aiGenerated: false,
      },
    });
  } catch (error) {
    console.error('AI Define Term Error (fallback):', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to generate a definition right now. Please try again later.',
    });
  }
};

// summarizeJudgment - simplified for fallback
const summarizeJudgment = async (req, res) => {
  try {
    const text = String(req.body?.text ?? '').trim();

    if (!text) {
      return res.status(400).json({ success: false, message: 'The judgment text is required.' });
    }

    // Fallback: return a brief summary of the first part of the text
    const cappedText = text.replace(/\s+/g, ' ').trim().slice(0, 2000);
    const summary = 'Summary: ' + cappedText.substring(0, 200) + (cappedText.length > 200 ? '...' : '');

    return res.status(200).json({ success: true, data: { answer: summary } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Unable to process the judgment text.' });
  }
};

// extractPrinciples - simplified for fallback
const extractPrinciples = async (req, res) => {
  try {
    const text = String(req.body?.text ?? '').trim();

    if (!text) {
      return res.status(400).json({ success: false, message: 'The judgment text is required.' });
    }

    // Fallback: extract first few sentences as principles
    const cappedText = text.replace(/\s+/g, ' ').trim().slice(0, 2000);
    const principles = cappedText.split('.').slice(0, 5).join('. ') + '.';

    return res.status(200).json({ success: true, data: { answer: principles } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Unable to extract principles.' });
  }
};

// Get case chat history (MongoDB when connected, welcome message in fallback mode)
const getCaseChatHistory = async (req, res) => {
  try {
    const { caseId } = req.params;
    const userId = req.user?._id || req.user?.id;

    if (!caseId) {
      return res.status(400).json({ success: false, message: 'caseId parameter is required.' });
    }

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    if (!global.dbConnected) {
      return res.status(200).json({
        success: true,
        data: {
          messages: DEFAULT_CASE_CHAT_WELCOME,
        },
      });
    }

    const session = await ChatSession.findOne({ userId, caseId });

    if (!session || !Array.isArray(session.messages) || session.messages.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          messages: DEFAULT_CASE_CHAT_WELCOME,
        },
      });
    }

    const messages = session.messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'ai' : msg.role,
      text: msg.text,
      isStarred: msg.isStarred || false,
      timestamp: msg.createdAt,
    }));

    return res.status(200).json({
      success: true,
      data: {
        messages,
      },
    });
  } catch (error) {
    console.error('Fetch case chat history error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch case chat history.',
      data: {
        messages: DEFAULT_CASE_CHAT_WELCOME,
      },
    });
  }
};

// NEW: Toggle message star
const toggleMessageStar = async (req, res) => {
  try {
    const { caseId, messageId } = req.params;
    const userId = req.user?._id || req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }

    if (!caseId) {
      return res.status(400).json({ success: false, message: 'caseId parameter is required.' });
    }

    const legalCase = await LegalCase.findById(caseId);
    if (!legalCase) return res.status(404).json({ success: false, message: 'Case not found.' });
    const effectiveUserId = req.user?._id || req.user?.id;
    if (legalCase.createdBy && String(legalCase.createdBy) !== String(effectiveUserId)) return res.status(404).json({ success: false, message: 'Case not found.' });

    const session = await ChatSession.findOne({ userId, caseId });

    if (!session || !Array.isArray(session.messages)) {
      return res.status(404).json({ success: false, message: 'Chat session not found.' });
    }

    // Try to find message by _id first, then by index
    let messageIdx = -1;

    if (session.messages.some(m => m._id && m._id.toString() === messageId)) {
      messageIdx = session.messages.findIndex(m => m._id && m._id.toString() === messageId);
    } else {
      messageIdx = parseInt(messageId, 10);
      if (isNaN(messageIdx) || messageIdx < 0 || messageIdx >= session.messages.length) {
        return res.status(404).json({ success: false, message: 'Message not found.' });
      }
    }

    const message = session.messages[messageIdx];

    // Toggle the isStarred boolean
    message.isStarred = !message.isStarred;

    // Save the session
    await session.save();

    return res.status(200).json({ success: true, data: { isStarred: message.isStarred } });
  } catch (error) {
    console.error('Toggle message star error:', error?.message || String(error));
    return res.status(500).json({ success: false, message: 'Failed to toggle message star.' });
  }
};

// Export all functions
module.exports = {
  chatWithAI, caseSpecificChat, simpleCaseChat, explainLaw, summarizeJudgment, extractPrinciples, defineTerm, searchCasesInMemory, findCaseByIdInMemory, getCaseChatHistory, toggleMessageStar };