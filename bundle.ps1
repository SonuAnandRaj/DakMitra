$maxBundles     = 9
$excludePattern = '^(ai_upload|\.git)(/|\\)|^commands\.txt$'

$repoRoot = (git rev-parse --show-toplevel 2>$null)
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) {
    Write-Error "Git command failed. Make sure you are inside the DakMitra git repository."
    return
}
$root   = ($repoRoot.Trim() -replace '/', '\')
$outDir = Join-Path $root "ai_upload"
$utf8   = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir | Out-Null
}
Get-ChildItem -LiteralPath $outDir -Filter "bundle-*.txt" -ErrorAction SilentlyContinue | Remove-Item -Force

$gitFiles = @(git -C $root -c core.quotepath=false ls-files --cached --others --exclude-standard)
if ($LASTEXITCODE -ne 0) {
    Write-Error "Git ls-files failed."
    return
}

$files = $gitFiles |
    Where-Object { $_ -and ($_ -notmatch $excludePattern) } |
    Sort-Object { if ($_ -match '/') { 1 } else { 0 } }, { $_ }

function Test-IsBinaryFile([string]$Path) {
    $ext = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
    $binExts = @(
        '.png','.jpg','.jpeg','.gif','.webp','.ico','.bmp','.pdf',
        '.xlsx','.xls','.docx','.pptx','.zip','.rar','.7z',
        '.mp3','.mp4','.wav','.woff','.woff2','.ttf','.eot','.exe','.dll'
    )
    if ($binExts -contains $ext) { return $true }

    $fs = $null
    try {
        $fs = [System.IO.File]::OpenRead($Path)
        $len = [int][Math]::Min([long]8192, $fs.Length)
        if ($len -eq 0) { return $false }
        $buf = New-Object byte[] $len
        [void]$fs.Read($buf, 0, $len)
        if ($len -ge 2 -and (($buf[0] -eq 0xFF -and $buf[1] -eq 0xFE) -or ($buf[0] -eq 0xFE -and $buf[1] -eq 0xFF))) {
            return $false
        }
        for ($i = 0; $i -lt $len; $i++) {
            if ($buf[$i] -eq 0) { return $true }
        }
        return $false
    } finally {
        if ($fs) { $fs.Dispose() }
    }
}

$skippedBinary = New-Object System.Collections.Generic.List[string]
$missingPaths  = New-Object System.Collections.Generic.List[string]
$entries       = New-Object System.Collections.Generic.List[object]
$sortOrder     = 0

foreach ($relPath in $files) {
    $fullPath = Join-Path $root ($relPath -replace '/', '\')
    if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        $missingPaths.Add($relPath)
        continue
    }
    if (Test-IsBinaryFile $fullPath) {
        $skippedBinary.Add($relPath)
        continue
    }

    $fileLines = [System.IO.File]::ReadAllLines($fullPath)
    $charCount = [long](($fileLines | Measure-Object -Property Length -Sum).Sum) + $fileLines.Length

    $entries.Add([PSCustomObject]@{
        Header    = "// ===== FILE: $relPath ====="
        Label     = $relPath
        Lines     = $fileLines
        Weight    = [Math]::Max(1L, $charCount)
        SortOrder = $sortOrder++
    })
}

if ($entries.Count -eq 0) {
    Write-Host "No text files found to bundle." -ForegroundColor Yellow
    return
}

$bundleCount = [Math]::Min($maxBundles, $entries.Count)
$buckets = @(for ($b = 0; $b -lt $bundleCount; $b++) {
    [PSCustomObject]@{
        Weight  = 0L
        Entries = New-Object System.Collections.Generic.List[object]
    }
})

# Distribute whole files by character size (largest first -> least-loaded bucket; never splits files)
foreach ($entry in ($entries | Sort-Object -Property Weight -Descending)) {
    $target = $buckets[0]
    for ($b = 1; $b -lt $buckets.Count; $b++) {
        if ($buckets[$b].Weight -lt $target.Weight) { $target = $buckets[$b] }
    }
    $target.Entries.Add($entry)
    $target.Weight += $entry.Weight
}

$activeBuckets = @($buckets | Where-Object { $_.Entries.Count -gt 0 })
$totalCodeLines = [long](($entries | ForEach-Object { $_.Lines.Count } | Measure-Object -Sum).Sum)
$manifestLines = New-Object System.Collections.Generic.List[string]
$manifestLines.Add("// ===== BUNDLE MANIFEST ($($activeBuckets.Count) bundles, $($entries.Count) files, $totalCodeLines lines of code) =====")
for ($i = 0; $i -lt $activeBuckets.Count; $i++) {
    $labels = ($activeBuckets[$i].Entries | Sort-Object -Property SortOrder | ForEach-Object { $_.Label }) -join ", "
    $manifestLines.Add("// bundle-$($i + 1).txt -> $labels")
}

for ($i = 0; $i -lt $activeBuckets.Count; $i++) {
    $bundleNum = $i + 1
    $outLines  = New-Object System.Collections.Generic.List[string]
    $outFiles  = New-Object System.Collections.Generic.List[string]

    if ($bundleNum -eq 1) {
        foreach ($ml in $manifestLines) { $outLines.Add($ml) }
    }

    foreach ($entry in ($activeBuckets[$i].Entries | Sort-Object -Property SortOrder)) {
        if ($outLines.Count -gt 0) { $outLines.Add("") }
        $outLines.Add($entry.Header)
        foreach ($line in $entry.Lines) { $outLines.Add($line) }
        $outFiles.Add($entry.Label)
    }

    $outPath = Join-Path $outDir ("bundle-{0}.txt" -f $bundleNum)
    [System.IO.File]::WriteAllLines($outPath, $outLines.ToArray(), $utf8)
    $kb = [Math]::Round((Get-Item -LiteralPath $outPath).Length / 1KB, 1)
    Write-Host ("Created bundle-{0}.txt ({1} KB, {2} lines) -> {3}" -f $bundleNum, $kb, $outLines.Count, ($outFiles -join ", ")) -ForegroundColor Green
}

if ($skippedBinary.Count -gt 0) {
    Write-Host ("Skipped binary files: " + ($skippedBinary -join ", ")) -ForegroundColor Yellow
}
if ($missingPaths.Count -gt 0) {
    Write-Host ("WARNING - Missing/unreadable paths: " + ($missingPaths -join ", ")) -ForegroundColor Red
}