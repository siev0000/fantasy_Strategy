# Codexの詳細作業手順

This document contains the detailed mandatory workflows moved from AGENTS.md on 2026-12-16. Paths in code spans are repository-relative unless stated otherwise. Follow the applicable section before beginning the corresponding work. Do not load unrelated sections during routine startup.

## Spreadsheet-managed data, approval and execution

The user authors and balances skills, affixes, equipment, classes, and races in `@game_data`. Follow [the data workflow](../SPREADSHEET_DATA_WORKFLOW.md). **2026-12-16 user-approved workflow (supersedes the 2026-12-14 blanket pre-registration confirmation rule):** Separate specification approval from implementation status. Before proposing or editing, inspect the latest approved decisions, authoritative definitions, related tasks and handoff. Persist confirmed specifications in their existing authoritative location and link unfinished implementation tasks; do not turn a confirmed but unimplemented decision into a proposal. When the user has confirmed the concrete specification and requests registration, or approves the presented change, that is sufficient authorization for the corresponding logical records, dictionary entries, documentation, and task recording; do not ask again merely because a destination, cell address, or execution step differs. Recording confirmed decisions in their correct authoritative location and adding pending implementation tasks does not require another approval. Identify the current cells by name and headers, use the agreed values and existing notation, report the actual target cells and readback. Same-meaning technical corrections (including moved rows, ordinary formula inheritance, formatting and validation preservation) do not require reapproval. New or changed effects, numbers, logical targets, unapproved deletion, destructive changes, or an expansion beyond the approved scope require approval; proposals or a bare request to continue are not approval of new content. For unimplemented mechanics, record confirmed notation and specification in the dictionary, CS description or relevant rules and an implementation task; do not invent missing execution tokens or publish incomplete runtime definitions. Preserve formulas, unrelated data, and the existing publication safeguards. Do not equate user-approved specification with implemented/verified behavior.

**Execute approved work through completion (2026-12-15, approval boundary updated 2026-12-16):** Once the logical scope and concrete specification have been approved, perform available edits, regeneration, validation, commit and readback in the same request, subject to publication safeguards. Do not require separate approval for source recording, unchanged cell values, derived output or other necessary steps in the approved scope. Follow the latest data workflow for new or materially changed content, destructive edits, and exceptions. A request to regenerate/publish approved source data does not authorize new design changes. Check current HEAD and paths for concurrent changes; resolve technical conflicts without repeated approval, but do not overwrite a materially changed record. Stop only the blocked operation, report the exact blocker and completed steps. No manual edits to generated JSON.

Use the latest XLSX export and the existing local converter for spreadsheet-managed data by default. Limit conversion to the requested sheets when possible, and inspect the converter report and generated JSON diff. Read live cells only when the task requires live-only information or a fresh XLSX export is unavailable. Limit those reads to the needed range.

Before planning, creating, or editing enchantments/affixes (`付与`), read the `付与データ・命名・効果運用ルール` section of `docs/SPREADSHEET_DATA_WORKFLOW.md`. Check the latest export of the `付与` and `用語辞書` tabs (columns A:B) and confirm actual effect semantics before assigning any `初期効果`. Do not invent `効果:...` tokens, substitute similar-but-different effects, or restore rows/values the user deleted. The sheet is the editing source, and changes to the sheet are not proof of converter/runtime implementation.

Before proposing, creating, editing, or balancing skills (including design-only conversations without implementation), read the `CSスキル作成・既存効果再利用ルール` and `スキル設計・威力参照の共通原則` sections of `docs/SPREADSHEET_DATA_WORKFLOW.md`, `docs/rules/units/戦闘ダメージ・耐性ルール.md`, and `docs/rules/units/スキル効果対応状況.md`. Check the current `@game_data` CS, 用語辞書, スキル一覧 notation and related class rows using the export/live-read policy above. For class skill layouts, also read `docs/CLASS_SKILL_RULES.md` before proposing, not only before editing. Use the current rules for judgement stats, additional power, base power and fixed/percentage modifiers; do not make users repeat documented rules. If the source sheet or runtime behavior cannot be verified, identify what remains unverified and distinguish design decisions from implementation. A proposal-only request does not authorize edits, including new definitions and unset cells. Register only concrete confirmed specifications under the rule above.

When creating a new class or intentionally redesigning a class skill layout in `CS` / `クラス`, read `docs/CLASS_SKILL_RULES.md` before writing to the spreadsheet. Check which class levels unlock skills for each unit type and how the selected active and passive skills support the class role. After editing, read back the `CS` rows and `クラス` Skill1-Skill10 values before reporting completion.


## File operations (when using the PowerShell/bash helpers)

---

**Rule:** In each command, **define → use**. Do **not** escape `$`. Use generic `'path/to/file.ext'`.

---

## 1) READ (UTF‑8 no BOM, line‑numbered)

```bash
bash -lc 'powershell -NoLogo -Command "
$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false);
Set-Location -LiteralPath (Convert-Path .);
function Get-Lines { param([string]$Path,[int]$Skip=0,[int]$First=40)
  $enc=[Text.UTF8Encoding]::new($false)
  $text=[IO.File]::ReadAllText($Path,$enc)
  if($text.Length -gt 0 -and $text[0] -eq [char]0xFEFF){ $text=$text.Substring(1) }
  $ls=$text -split "`r?`n"
  for($i=$Skip; $i -lt [Math]::Min($Skip+$First,$ls.Length); $i++){ "{0:D4}: {1}" -f ($i+1), $ls[$i] }
}
Get-Lines -Path "path/to/file.ext" -First 120 -Skip 0
"'
```

---

## 2) WRITE (UTF‑8 no BOM, atomic replace, backup)

```bash
bash -lc 'powershell -NoLogo -Command "
$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false);
Set-Location -LiteralPath (Convert-Path .);
function Write-Utf8NoBom { param([string]$Path,[string]$Content)
  $dir = Split-Path -Parent $Path
  if (-not (Test-Path $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  $tmp = [IO.Path]::GetTempFileName()
  try {
    $enc = [Text.UTF8Encoding]::new($false)
    [IO.File]::WriteAllText($tmp,$Content,$enc)
    Move-Item $tmp $Path -Force
  }
  finally {
    if (Test-Path $tmp) {
      Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    }
  }
}
$file = \"path/to/your_file.ext\"
$enc  = [Text.UTF8Encoding]::new($false)
$old  = (Test-Path $file) ? ([IO.File]::ReadAllText($file,$enc)) : ''
Write-Utf8NoBom -Path $file -Content ($old+\"`nYOUR_TEXT_HERE`n\")
"'
```
