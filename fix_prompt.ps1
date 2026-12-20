$filePath = 'C:\Users\SUN RISE\OneDrive\Desktop\CASE_LENS (1)\controllers\aiController.js'
$content = Get-Content -Path $filePath -Raw

$oldText = "a)-d) above. Do not skip any section. Do not return raw markdown symbols like ** or"
$newText = "1)-4) above. Do not skip any section. Do not return raw markdown symbols like ** or"

if ($content -match [regex]::Escape($oldText)) {
    $content = $content -replace [regex]::Escape($oldText), $newText
    Set-Content -Path $filePath -Value $content
    Write-Host "Replaced successfully"
} else {
    Write-Host "Old text not found"
}