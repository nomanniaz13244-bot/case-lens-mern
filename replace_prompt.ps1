$filePath = 'C:\Users\SUN RISE\OneDrive\Desktop\CASE_LENS (1)\controllers\aiController.js'
$content = Get-Content -Path $filePath -Raw

# Replace the a) Legal Definition line
$content = $content -replace 'a) Legal Definition: 2-4 lines defining the term under Pakistani law, citing the relevant statute/section \(e\.g\., "Murder is defined under Section 300 of the Pakistan Penal Code \(PPC\) as Qatl-e-Amd\.?\). Use ONLY the retrieved Statute/LegalTerm context if available\. If not available, say so honestly\.', '1. **Legal Definition** — 2-4 lines using STATUTES/LEGAL TERMS context, citing the exact section (e.g., "Murder (Qatl-e-Amd) is defined under Section 300 PPC as Qatl-e-Amd, the intentional killing of another human being."). If definition not in context, say "Definition not available in repository" — do not invent.'

# Replace the b) Applicable Sections line  
$content = $content -replace 'b) Applicable Sections: list relevant sections \(e\.g\., PPC 300, 302; CrPC 497 if bail\)\. If none in context, say "No specific sections found in repository\."', '2. **Applicable Sections** — bullet list (PPC 300, 302, CrPC 497 if bail). If none in context, say "No specific sections found in repository."'

# Replace the c) Key Points / Punishment line
$content = $content -replace 'c) Key Points / Punishment: brief summary \(e\.g\., "Punishment: death or life imprisonment under Section 302 PPC"\)\. Keep to 2-3 lines\. If not in context, say "Punishment details not available in repository\."', '3. **Punishment** — e.g., "Death or life imprisonment under Section 302 PPC". Keep to 2-3 lines. If not in context, say "Punishment details not available in repository."'

# Replace the d) Relevant Case Law line
$content = $content -replace 'd) Relevant Case Law: cite up to 3 cases from the retrieved LegalCase context with citation format \(PLD/SCMR/YLR format\)\. If a citation is not available in repository, write "Citation: not available in repository"\. Do NOT use internal IDs like PAK-0340 as citations\. Use the case context provided\. Format with Markdown: headings for sections, bullet points for lists\. Keep each section concise \(2-4 lines\)\.', '4. **Relevant Case Law** — up to 3 cases from CASE LAW context with citation, court, year and verdict. If a citation is not available in repository, write "Citation: not available in repository". Do NOT use internal IDs like PAK-0340 as citations. Use the case context provided.'

# Replace the INSTRUCTION line
$content = $content -replace 'INSTRUCTION: Follow the exact order 1)-4\) above\. Do not skip any section\. Do not return raw markdown symbols like \*\* or \#\#\# as plain text — render them as headings/bullets', 'INSTRUCTION: Follow the exact order 1)-4) above. Do not skip any section. Do not return raw markdown symbols like ** or ### as plain text — render them as headings/bullets'

# Actually the INSTRUCTION was already replaced. Let me just check and write.
Write-Output "Replacing complete. Writing file..."
Set-Content -Path $filePath -Value $content
Write-Host "Done!"