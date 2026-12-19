param(
    [string]$Workbook,
    [string]$Sheets,
    [switch]$ValidateOnly
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$env:PYTHONIOENCODING = 'utf-8'

try {
    Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
    if (-not $Workbook) {
        $latest = $null
        foreach ($path in @('game_data.xlsx', '../game_data.xlsx')) {
            if (Test-Path -LiteralPath $path -PathType Leaf) {
                $candidate = Get-Item -LiteralPath $path
                if (-not $latest -or $candidate.LastWriteTimeUtc -gt $latest.LastWriteTimeUtc) {
                    $latest = $candidate
                }
            }
        }
        if ($latest) { $Workbook = $latest.FullName }
    }
    if (-not $Workbook) {
        Write-Host 'リポジトリ直下と親フォルダに game_data.xlsx がありません。'
        Write-Host 'Google スプレッドシートの @game_data を「ファイル → ダウンロード → Microsoft Excel (.xlsx)」で保存し、選択してください。'
        $folderSettings = Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' -ErrorAction SilentlyContinue
        $downloadFolder = [Environment]::ExpandEnvironmentVariables([string]$folderSettings.'{374DE290-123F-4565-9164-39C4925E467B}')
        if (-not $downloadFolder) { $downloadFolder = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads' }

        Add-Type -AssemblyName System.Windows.Forms
        $picker = [System.Windows.Forms.OpenFileDialog]::new()
        try {
            $picker.Title = 'ダウンロードした @game_data の .xlsx を選択'
            $picker.Filter = 'Excel ブック (*.xlsx)|*.xlsx'
            $picker.RestoreDirectory = $true
            if (Test-Path -LiteralPath $downloadFolder -PathType Container) { $picker.InitialDirectory = $downloadFolder }
            if ($picker.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { exit 0 }
            $Workbook = $picker.FileName
        } finally {
            $picker.Dispose()
        }
    }

    $inputFile = Get-Item -LiteralPath $Workbook
    if ($inputFile.PSIsContainer -or $inputFile.Extension -ine '.xlsx') {
        throw '@game_data からダウンロードした .xlsx を指定してください。'
    }

    if (-not $Sheets) {
        $Sheets = Read-Host '変更したシート名を入力（例 出現敵、複数は 出現敵,ネームドユニット）'
    }
    $sheetNames = @($Sheets -split '[,、]' | ForEach-Object { $_.Trim() } | Where-Object { $_ } | Select-Object -Unique)
    if (-not $sheetNames.Count) { exit 0 }

    $python = Get-Command py.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $pythonArgs = @('-3')
    if (-not $python) {
        $python = Get-Command python.exe -CommandType Application | Select-Object -First 1
        $pythonArgs = @()
    }
    # CS is exported by its dedicated converter; do not pass it to the general converter.
    $hasCS = $sheetNames -contains 'CS'
    $normalSheets = @($sheetNames | Where-Object { $_ -ine 'CS' })
    $converterArgs = @('scripts/game_data_converter.py', '--input', $inputFile.FullName, '--partial')
    foreach ($name in $normalSheets) { $converterArgs += @('--sheet', $name) }

    Write-Host "入力 $($inputFile.FullName)"
    Write-Host "更新日時 $($inputFile.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))"
    Write-Host "対象 $($sheetNames -join '、')"
    if ($normalSheets -contains '出現敵' -or $normalSheets -contains 'モンスター合成') {
        Write-Host '出現敵のIDは自動生成します。素材列がある場合は地形なしの行も含め、モンスター合成JSONを同時更新します。'
    }
    $previewReport = Join-Path ([IO.Path]::GetTempPath()) ("fantasy-strategy-data-check-" + [Guid]::NewGuid() + ".json")
    if ($hasCS) {
        $csStage = Join-Path ([IO.Path]::GetTempPath()) ("fantasy-strategy-cs-" + [Guid]::NewGuid())
        $csPreview = Join-Path $csStage 'preview/スキル一覧.json'
        $csPublish = Join-Path $csStage 'publish/スキル一覧.json'
        & $python.Source @pythonArgs 'scripts/cs_skill_json_converter.py' $inputFile.FullName -o $csPreview --design-preview --partial
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    if ($normalSheets.Count -gt 0) {
        $normalPreviewArgs = @($converterArgs)
        if ($hasCS) { $normalPreviewArgs += @('--skill-catalog', $csPreview) }
        & $python.Source @pythonArgs @normalPreviewArgs --dry-run --report $previewReport
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    if ($ValidateOnly -or (Read-Host '検証結果を確認し、ゲーム用JSONを更新する場合は Y') -ine 'Y') { exit 0 }

    if ($hasCS) {
        & $python.Source @pythonArgs 'scripts/cs_skill_json_converter.py' $inputFile.FullName -o $csPublish --publish-design --partial
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        $csFiles = @('スキル一覧.json', 'ゴーレム追加スキル.json')
        foreach ($name in $csFiles) {
            $preview = Join-Path (Split-Path -Parent $csPreview) $name
            $published = Join-Path (Split-Path -Parent $csPublish) $name
            # Missing golem output in a fresh staging directory means no golem rows.
            if ($name -eq 'ゴーレム追加スキル.json') {
                if (-not (Test-Path -LiteralPath $preview)) { [IO.File]::WriteAllText($preview, "[]`n", [Text.UTF8Encoding]::new($false)) }
                if (-not (Test-Path -LiteralPath $published)) { [IO.File]::WriteAllText($published, "[]`n", [Text.UTF8Encoding]::new($false)) }
            }
            if ((Get-FileHash -LiteralPath $preview).Hash -ne (Get-FileHash -LiteralPath $published).Hash) {
                throw "CS検証時と本番変換時の出力が一致しません: $name"
            }
        }
    }
    if ($normalSheets.Count -gt 0) {
        $normalPublishArgs = @($converterArgs)
        if ($hasCS) { $normalPublishArgs += @('--skill-catalog', $csPublish) }
        & $python.Source @pythonArgs @normalPublishArgs
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    if ($hasCS) {
        foreach ($name in $csFiles) {
            Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $csPublish) $name) -Destination 'data/source/export/json' -Force
        }
    }
    git --no-pager diff --stat -- data/source/export/json
    exit 0
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
