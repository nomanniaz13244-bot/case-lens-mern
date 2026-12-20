const fs = require('fs');
let content = fs.readFileSync('./controllers/aiController.js', 'utf8');

// Replace each line of the system prompt
content = content.replace(
  'a) Legal Definition: 2-4 lines defining the term under Pakistani law, citing the relevant statute/section (e.g., "Murder is defined under Section 300 of the Pakistan Penal Code (PPC) as Qatl-e-Amd..."). Use ONLY the retrieved Statute/LegalTerm context if available. If not available, say so honestly.',
  '1. **Legal Definition** — 2-4 lines using STATUTES/LEGAL TERMS context, citing the exact section (e.g., "Murder (Qatl-e-Amd) is defined under Section 300 PPC as Qatl-e-Amd, the intentional killing of another human being."). If definition not in context, say "Definition not available in repository" — do not invent.'
);

content = content.replace(
  'b) Applicable Sections: list relevant sections (e.g., PPC 300, 302; CrPC 497 if bail). If none in context, say "No specific sections found in repository."',
  '2. **Applicable Sections** — bullet list (PPC 300, 302, CrPC 497 if bail). If none in context, say "No specific sections found in repository."'
);

content = content.replace(
  'c) Key Points / Punishment: brief summary (e.g., "Punishment: death or life imprisonment under Section 302 PPC"). Keep to 2-3 lines. If not in context, say "Punishment details not available in repository."',
  '3. **Punishment** — e.g., "Death or life imprisonment under Section 302 PPC". Keep to 2-3 lines. If not in context, say "Punishment details not available in repository."'
);

content = content.replace(
  'd) Relevant Case Law: cite up to 3 cases from the retrieved LegalCase context with citation format (PLD/SCMR/YLR format). If a citation is not available in repository, write "Citation: not available in repository". Do NOT use internal IDs like PAK-0340 as citations. Use the case context provided. Format with Markdown: headings for sections, bullet points for lists. Keep each section concise (2-4 lines).',
  '4. **Relevant Case Law** — up to 3 cases from CASE LAW context with citation, court, year and verdict. If a citation is not available in repository, write "Citation: not available in repository". Do NOT use internal IDs like PAK-0340 as citations. Use the case context provided.'
);

fs.writeFileSync('./controllers/aiController.js', content);
console.log('System prompt lines replaced successfully');