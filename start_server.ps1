Set-Location -LiteralPath $PSScriptRoot
$env:AI_PROVIDER = 'groq'

if ([string]::IsNullOrWhiteSpace($env:GROQ_API_KEY)) {
    throw 'GROQ_API_KEY environment variable is required.'
}

& node server.js
