$filePath = 'C:\Users\SUN RISE\OneDrive\Desktop\CASE_LENS (1)\controllers\aiController.js'
$content = Get-Content -Path $filePath -Raw

$lines = $content -split "`n"
for ($i = 288; $i -lt 305; $i++) {
    Write-Host ("Line " + $i + ": " + $lines[$i])
}