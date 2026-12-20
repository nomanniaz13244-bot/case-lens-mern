const mongoose = require('mongoose');
const Draft = require('../models/Draft');
const DraftTemplate = require('../models/DraftTemplate');
const { DOCUMENT_TYPES } = Draft;
const { generateAIResponse } = require('../services/aiService');
const { checkCredits, deductCredits } = require('../services/creditService');

const MAX_INSTRUCTIONS_LENGTH = 8000;
const MAX_DRAFT_LENGTH = 30000;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const clean = (value) => String(value ?? '').trim();

const getUserId = (req) => req.user?._id || req.user?.id;

const isValidId = (id) => mongoose.Types.ObjectId.isValid(String(id || ''));

/**
 * Prefer Groq for drafting (as required by the SRS) whenever a key exists.
 * `DRAFTING_AI_PROVIDER` can override this, and the global AI_PROVIDER is used
 * as the final fallback so the module still works with Gemini/KIE setups.
 */
const getDraftingOptions = (maxTokens) => {
  const options = { temperature: 0.2, maxTokens };
  const preferred = clean(process.env.DRAFTING_AI_PROVIDER).toLowerCase();

  if (preferred) {
    options.provider = preferred;
  } else if (process.env.GROQ_API_KEY) {
    options.provider = 'groq';
  } else if (process.env.GEMINI_API_KEY) {
    options.provider = 'gemini';
  } else if (process.env.KIE_API_KEY) {
    options.provider = 'kie';
  }

  return options;
};

// Per-document-type scaffolds. The model must CONVERT the user's raw story
// into the formal structure of the selected document — never repeat it.
const DOCUMENT_SCAFFOLDS = {
  'Legal Notice': `- Start with 'IN THE COURT OF [Name of Court / Jurisdiction]' (if pre-litigation notice, state 'LEGAL NOTICE UNDER SECTION 80 CPC' on its own line) and date '[Date]'.
- Add 'TO:' with '[Opposite Party Name], [Address], CNIC: [CNIC]' and 'FROM:' with '[Client Name], [Address], CNIC: [CNIC], through [Advocate Name], Advocate'.
- Write a 'SUBJECT:' line summarising the grievance in one formal sentence.
- Under the 'FACTS' heading, translate the user's story into numbered formal legal paragraphs (use terms like 'herein', 'whereas', 'my client', 'breach of contract', 'illegal and malafide conduct').
- Add a 'LEGAL GROUNDS' section citing applicable Pakistani statutes (e.g., Specific Relief Act 1877, Contract Act 1872, PPC, CrPC as applicable to the facts; do not invent sections).
- Add a '15-DAY DEMAND & WARNING' section stating clearly what the addressee must do within 15 days of receipt of this notice, and warning that failing compliance, the client shall be constrained to initiate civil and/or criminal proceedings at the addressee's sole risk, cost, and consequences.
- Close with 'Yours faithfully,' and a signature block with '[Advocate Name], [Address], [Date], [CNIC]'.`,
  'Civil Petition': `- Start with 'IN THE COURT OF [Name of Court]' on its own line.
- Add 'CASE TITLE:' and 'PETITION NO. [___] OF [Year]' with styled 'PARTIES:' ('[Client Name], CNIC: [CNIC], Resident of [Address] ... Petitioner VERSUS [Opposite Party Name], Resident of [Address] ... Respondent').
- Add a 'JURISDICTION' section stating territorial and pecuniary jurisdiction of the Hon'ble Court.
- Write a 'FACTS' (or 'MOST RESPECTFULLY SHEWETH:') section converting the user's story into numbered formal paragraphs.
- Add a 'GROUNDS' section citing relevant Pakistani Acts/Sections (CPC, Specific Relief Act 1877, Contract Act 1872, etc. as applicable).
- End with 'PRAYER:' asking the court for the specific relief strictly derived from the user's story.
- Close with 'VERIFICATION' (verified on oath at [City] on this [Date]) and signature block for '[Client Name]' and '[Advocate Name]'.`,
  'Constitutional Petition': `- Start with 'IN THE HIGH COURT OF [Province / Islamabad]' on its own line.
- Add 'PETITION UNDER ARTICLE 199 OF THE CONSTITUTION OF THE ISLAMIC REPUBLIC OF PAKISTAN, 1973' and 'CONSTITUTIONAL PETITION NO. [___] OF [Year]'.
- Add styled 'PARTIES:' ('[Client Name], CNIC: [CNIC], Resident of [Address] ... Petitioner VERSUS Federation of Pakistan / [Authority], [Address] ... Respondents').
- Write a 'FACTS' section converting the user's story into numbered formal paragraphs describing the impugned order/action and lack of alternate efficacious remedy.
- Add a 'LEGAL GROUNDS' section citing relevant constitutional Articles (e.g., Articles 4, 10-A, 14, 24, 199) and statutory provisions as supported by the facts.
- End with 'PRAYER:' listing the declarations, writs, and directions sought.
- Close with 'VERIFICATION' and signature block for '[Advocate Name], [Address], [Date]'.`,
  'Court Application': `- Start with 'IN THE COURT OF [Name of Court]' on its own line.
- Add 'APPLICATION UNDER SECTION [___] OF [Act / CPC / CrPC]' with styled 'PARTIES:' ('[Client Name], [Address] ... Applicant VERSUS [Opposite Party Name], [Address] ... Respondent').
- Write a 'FACTS' section converting the user's story into numbered formal paragraphs.
- Add a 'GROUNDS' section citing the relevant Act/Section under which the application is filed.
- End with 'PRAYER:' ('It is therefore most respectfully prayed that this Hon'ble Court may graciously be pleased to...') stating the specific relief.
- Close with 'VERIFICATION' (verified at [City] on [Date]) and signature block for '[Advocate Name]' and '[Client Name]'.`,
  'Basic Agreement': `- Start with 'THIS AGREEMENT is made on this [Date] at [City / Address]'.
- Add 'PARTIES:' ('BETWEEN [First Party Name], s/o [___], CNIC: [CNIC], resident of [Address] (hereinafter referred to as the "First Party") AND [Second Party Name], s/o [___], CNIC: [CNIC], resident of [Address] (hereinafter referred to as the "Second Party")').
- Add a 'RECITALS' ('WHEREAS...') section converting the user's story into formal recitals.
- Add 'TERMS & CONDITIONS' as numbered operative clauses (1., 2., 3...) covering consideration, obligations, timelines, governing law (Laws of the Islamic Republic of Pakistan), and dispute resolution.
- Close with 'SIGNATURES' blocks for both First Party, Second Party, and two Witnesses ('[Witness 1 Name], CNIC: [CNIC]' and '[Witness 2 Name], CNIC: [CNIC]') with '[Date]'.`,
  'Agreement': `- Start with 'THIS AGREEMENT is made on this [Date] at [City / Address]'.
- Add 'PARTIES:' ('BETWEEN [First Party Name], s/o [___], CNIC: [CNIC], resident of [Address] (hereinafter referred to as the "First Party") AND [Second Party Name], s/o [___], CNIC: [CNIC], resident of [Address] (hereinafter referred to as the "Second Party")').
- Add a 'RECITALS' ('WHEREAS...') section converting the user's story into formal recitals.
- Add 'TERMS & CONDITIONS' as numbered operative clauses (1., 2., 3...) covering consideration, obligations, timelines, governing law (Laws of the Islamic Republic of Pakistan), and dispute resolution.
- Close with 'SIGNATURES' blocks for both First Party, Second Party, and two Witnesses ('[Witness 1 Name], CNIC: [CNIC]' and '[Witness 2 Name], CNIC: [CNIC]') with '[Date]'.`,
};

const buildGeneratePrompt = (documentType, instructions, customScaffold) => `You are a senior Pakistani Advocate. The user will provide raw facts or instructions. You must DRAFT a formal ${documentType}.

CRITICAL RULE — CONVERT, DO NOT REPEAT:
- The user's story is raw input, never part of the final document. Rephrase it into formal legal English with proper pleading language.
- Do NOT copy the user's sentences, quotations, tone, or phrasing into the draft. Transform them: first-person client narration becomes third-person pleading language ('my client' becomes 'the complainant'/'the petitioner', 'he didn't deliver the goods' becomes 'the respondent failed, neglected and refused to deliver the contracted goods').

Structure — follow the document scaffold exactly:
${customScaffold || DOCUMENT_SCAFFOLDS[documentType] || DOCUMENT_SCAFFOLDS['Legal Notice']}

Universally applicable Pakistani drafting rules:
- Use formal Pakistani legal conventions ("MOST RESPECTFULLY SHOWETH", "It is respectfully prayed that", "PRAYER", "VERIFICATION", "Yours faithfully").
- Every case-specific fact must remain exactly as given by the user — never invent names, dates, amounts, statutory sections or facts. Use bracketed placeholders such as [Client Name], [Opposite Party], [Court], [Date], [Address], [CNIC], [Amount], [Section] whenever information is missing, keeping the user's given facts in place of the relevant placeholders.
- Formatting: output clean plain-text paragraphs with proper spacing. Blank line between every block. Strictly output the required UPPERCASE headings (SUBJECT, FACTS, LEGAL GROUNDS, GROUNDS, JURISDICTION, PRAYER, VERIFICATION, RECITALS, TERMS & CONDITIONS, SIGNATURES) on their own line. Numbered clauses as '1.', '2.', '3.'. Keep sentences inside paragraphs on connected lines, never one-clause-per-line.
- Do NOT use markdown syntax: no '#', '##', no **bold**, no bullet characters '*', '-', no code fences.
- Return ONLY the finished draft text. Do not include explanations, commentary, or notes.`;

const buildEditPrompt = (instruction) => `You are a legal editor. Modify the following text according to this instruction: ${instruction}.

Rules:
- You MUST actually rewrite the text. Do NOT return the original text unchanged. Rephrase sentences and restructure paragraphs so the output is visibly different from the input.
- Return ONLY the updated legal text, without any conversational filler like 'Here is the updated text'.
- Preserve every fact, name, date, amount, statutory reference, and bracketed placeholder from the original draft. Do not invent new facts.
- Preserve the professional Pakistani legal format, headings, numbered paragraphs, prayer/relief clause, and signature blocks.
- Keep the legal meaning intact.
- Return ONLY the revised draft text. Do not include explanations, commentary, markdown code fences, or notes.`;

// ─── POST /api/drafting/generate ─────────────────────────────────────────────
// @desc   Generate a new legal draft with AI and save it
// @access Private (JWT)
const generateDraft = async (req, res) => {
  try {
    const documentType = clean(req.body?.documentType);
    const instructions = clean(req.body?.instructions);

    if (!documentType) {
      return res.status(400).json({
        success: false,
        message: 'Please select a document type.',
      });
    }

    const customTemplate = DOCUMENT_TYPES.includes(documentType)
      ? null
      : await DraftTemplate.findOne({ name: documentType, isActive: true }).select('scaffold').lean();
    if (!DOCUMENT_TYPES.includes(documentType) && !customTemplate) {
      return res.status(400).json({
        success: false,
        message: 'This document type is not an active drafting template.',
      });
    }

    if (!instructions) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the case details or drafting instructions.',
      });
    }

    if (instructions.length > MAX_INSTRUCTIONS_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Instructions are too long. Please limit them to ${MAX_INSTRUCTIONS_LENGTH} characters.`,
      });
    }

    const systemPrompt = buildGeneratePrompt(documentType, instructions, customTemplate?.scaffold);

    console.log(
      `Draft generate request — type: "${documentType}" | instructions length: ${instructions.length}`
    );
    console.log('Raw instructions sent to AI:', instructions);

    const userId = req.user?.id || req.user?._id;
    const creditCheck = await checkCredits(userId, 3);
    if (!creditCheck.success) {
      return res.status(402).json({
        success: false,
        message: creditCheck.message || 'Insufficient credits. Please subscribe to continue.',
      });
    }

    const generatedContent = await generateAIResponse(
      systemPrompt,
      instructions,
      {
        userPrompt: `RAW FACTS FROM THE CLIENT:\n${instructions}\n\nDraft the formal ${documentType} now. Convert the raw facts above into the full professional format: do not repeat the client's words.`,
        ...getDraftingOptions(8000),
      }
    );

    const deduction = await deductCredits(userId, 3);

    const draft = await Draft.create({
      userId,
      documentType,
      instructions,
      generatedContent,
    });

    const draftObj = draft.toObject ? draft.toObject() : draft;
    return res.status(201).json({
      success: true,
      message: 'Draft generated successfully.',
      credits: deduction.newCredits,
      data: {
        ...draftObj,
        draft: draftObj,
        credits: deduction.newCredits,
      },
    });
  } catch (error) {
    console.error('Draft generation error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message:
        error?.message ||
        'Unable to generate the draft. Please check the AI configuration and try again.',
    });
  }
};

// ─── POST /api/drafting/edit ─────────────────────────────────────────────────
// @desc   Rewrite an existing draft ("Make it more formal", "Simplify the English")
// @access Private (JWT)
const editDraft = async (req, res) => {
  try {
    const text = clean(req.body?.text);
    const instruction = clean(req.body?.instruction);
    const draftId = clean(req.body?.draftId);
    const documentType = clean(req.body?.documentType);

    if (!text) {
      return res.status(400).json({
        success: false,
        message: 'There is no draft text to edit. Generate a draft first.',
      });
    }

    if (!instruction) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an editing instruction.',
      });
    }

    if (text.length > MAX_DRAFT_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `The draft is too long to edit. Please limit it to ${MAX_DRAFT_LENGTH} characters.`,
      });
    }

    // Verify ownership before spending an AI call.
    let draft = null;

    if (draftId) {
      if (!isValidId(draftId)) {
        return res.status(404).json({
          success: false,
          message: 'The draft could not be found.',
        });
      }

      draft = await Draft.findOne({ _id: draftId, userId: getUserId(req) });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'The draft could not be found.',
        });
      }
    }

    console.log(
      `Draft edit request — instruction: "${instruction}" | text length: ${text.length}`
    );
    console.log('Draft text sent to AI:', text);

    const revisedContent = await generateAIResponse(
      buildEditPrompt(instruction),
      text,
      {
        userPrompt: `Modify the draft according to this instruction: ${instruction}. Return only the updated legal text.`,
        ...getDraftingOptions(8000),
        // Rewriting needs some latitude — 0.2 makes the model echo the input.
        temperature: 0.4,
      }
    );

    if (!String(revisedContent || '').trim()) {
      return res.status(502).json({
        success: false,
        message: 'The AI did not return a revised draft. Please try again.',
      });
    }

    if (draft) {
      draft.editHistory.push({
        instruction,
        content: draft.generatedContent,
        editedAt: new Date(),
      });
      draft.generatedContent = revisedContent;
      await draft.save();
    } else {
      // The user pasted text without generating first — still persist the result.
      const customTemplate = !DOCUMENT_TYPES.includes(documentType)
        ? await DraftTemplate.findOne({ name: documentType, isActive: true }).select('_id').lean()
        : null;
      const safeDocumentType = DOCUMENT_TYPES.includes(documentType) || customTemplate
        ? documentType
        : DOCUMENT_TYPES[0];

      draft = await Draft.create({
        userId: getUserId(req),
        documentType: safeDocumentType,
        instructions: clean(req.body?.instructions) || instruction,
        generatedContent: revisedContent,
        editHistory: [{ instruction, content: text, editedAt: new Date() }],
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Draft updated successfully.',
      content: draft.generatedContent,
      data: draft,
    });
  } catch (error) {
    console.error('Draft edit error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message:
        error?.message ||
        'Unable to edit the draft. Please check the AI configuration and try again.',
    });
  }
};

const getAvailableTemplates = async (req, res) => {
  try {
    const templates = await DraftTemplate.find({ isActive: true }).select('name description').sort({ name: 1 }).lean();
    return res.json({ success: true, data: templates });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load draft templates.' });
  }
};

// ─── GET /api/drafting ───────────────────────────────────────────────────────
// @desc   List the signed-in user's saved drafts (pinned first, newest first)
// @access Private (JWT)
const getDrafts = async (req, res) => {
  try {
    const drafts = await Draft.find({ userId: getUserId(req) })
      .sort({ isPinned: -1, updatedAt: -1 })
      .limit(50)
      .select('-editHistory');

    return res.status(200).json({
      success: true,
      count: drafts.length,
      data: drafts,
    });
  } catch (error) {
    console.error('List drafts error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Unable to load saved drafts.',
    });
  }
};

// ─── GET /api/drafting/:id ───────────────────────────────────────────────────
// @desc   Load one saved draft
// @access Private (JWT)
const getDraftById = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    const draft = await Draft.findOne({
      _id: req.params.id,
      userId: getUserId(req),
    });

    if (!draft) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    return res.status(200).json({ success: true, data: draft });
  } catch (error) {
    console.error('Get draft error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Unable to load the draft.',
    });
  }
};

// ─── PUT /api/drafting/:id ───────────────────────────────────────────────────
// @desc   Persist manual edits made in the editor
// @access Private (JWT)
const saveDraft = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    const generatedContent = String(req.body?.generatedContent ?? '');

    if (!generatedContent.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Draft content cannot be empty.',
      });
    }

    if (generatedContent.length > MAX_DRAFT_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `The draft is too long. Please limit it to ${MAX_DRAFT_LENGTH} characters.`,
      });
    }

    const draft = await Draft.findOne({
      _id: req.params.id,
      userId: getUserId(req),
    });

    if (!draft) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    draft.generatedContent = generatedContent;
    await draft.save();

    return res.status(200).json({
      success: true,
      message: 'Draft saved.',
      data: draft,
    });
  } catch (error) {
    console.error('Save draft error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Unable to save the draft.',
    });
  }
};

// ─── DELETE /api/drafting/:id ────────────────────────────────────────────────
// @desc   Delete a saved draft
// @access Private (JWT)
const deleteDraft = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    const draft = await Draft.findOneAndDelete({
      _id: req.params.id,
      userId: getUserId(req),
    });

    if (!draft) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Draft deleted.',
      data: { _id: draft._id },
    });
  } catch (error) {
    console.error('Delete draft error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Unable to delete the draft.',
    });
  }
};

// ─── PATCH /api/drafting/:id/pin ─────────────────────────────────────────────
// @desc   Toggle a draft's pinned status (true -> false, false -> true)
// @access Private (JWT)
const toggleDraftPin = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    const draft = await Draft.findOne({
      _id: req.params.id,
      userId: getUserId(req),
    });

    if (!draft) {
      return res.status(404).json({
        success: false,
        message: 'Draft not found.',
      });
    }

    draft.isPinned = !draft.isPinned;
    // updateDocument=false keeps updatedAt untouched: pinning is bookkeeping,
    // not a content edit, and the list sorts on updatedAt.
    await draft.save({ timestamps: false });

    return res.status(200).json({
      success: true,
      message: draft.isPinned ? 'Draft pinned.' : 'Draft unpinned.',
      data: {
        _id: draft._id,
        isPinned: draft.isPinned,
      },
    });
  } catch (error) {
    console.error('Toggle draft pin error:', error?.message || String(error));
    return res.status(500).json({
      success: false,
      message: 'Unable to update the pin status.',
    });
  }
};

module.exports = {
  getAvailableTemplates,
  generateDraft,
  editDraft,
  getDrafts,
  getDraftById,
  saveDraft,
  deleteDraft,
  toggleDraftPin,
};
