# AGENTS.md

## Documentation source of truth

Before changing game behavior, read `docs/README.md` and follow its documentation priority.

When specifications conflict, use this order:

1. Current code / `data` / `config`
2. `docs/現状ゲーム仕様メモ.md`
3. Current subsystem rule documents
4. `docs/ALL_TASKS_UNIFIED.md`
5. Future-design notes
6. Old task notes / drafts / `progress.md`

Do not implement a rule only because it appears in `MEMO.md`, `NEXT_TASKS.md`, `RULE_TASKS.md`, a draft, or `progress.md`.
Treat `仮`, `暫定`, `将来`, and `未実装` items as proposals unless current code confirms them.
Update the relevant current document when a specification is intentionally changed.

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
  $ls=$text -split \"`r?`n\"
  for($i=$Skip; $i -lt [Math]::Min($Skip+$First,$ls.Length); $i++){ \"{0:D4}: {1}\" -f ($i+1), $ls[$i] }
}
Get-Lines -Path \"path/to/file.ext\" -First 120 -Skip 0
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

---

## Render 連携・デプロイ運用

Render の実設定を 2026-12-10（JST）に確認した記録。変更される可能性があるため、作業時は Render の実設定を再確認する。

| 項目 | 設定 |
| --- | --- |
| GitHub | https://github.com/siev0000/fantasy_Strategy |
| Render サービス名 | `fantasy_Strategy` |
| 公開 URL（Render 設定値） | https://fantasy-strategy.onrender.com |
| デプロイ対象ブランチ | `ui/mobile-responsive-port-20260912` |
| 自動デプロイ | On Commit（対象ブランチへのコミット） |
| サービス種別・ランタイム | Web Service / Node.js |
| プラン・リージョン | Free / Singapore |
| ビルドコマンド | `npm ci && npm run build:front` |
| 起動コマンド | `node server.js` |
| HTTP ヘルスチェックパス | `/health` |

- 公開・デプロイ・障害調査時は、このリポジトリに対応する Render サービス名と公開 URL を照合し、対象ブランチ・自動デプロイ設定を再確認する。
- `main` への変更だけでは、このサービスの自動デプロイ対象にならない。公開反映が必要な場合は対象ブランチとの差分を確認し、無断でマージ・ブランチ変更をしない。
- 文書のみの変更でデプロイ不要の場合は、コミットメッセージに `[skip render]` を付ける。
- GitHub の変更完了と Render の公開反映完了を区別する。必要に応じて最新デプロイの状態・対象コミット・エラーログ・公開 URL の応答を確認し、未確認事項は明記する。
- 手動デプロイ、再起動、環境変数・プラン・サービス設定の変更はユーザーの明示的な指示なしに実行しない。
- API キー、トークン、接続文字列、環境変数の秘密値等をリポジトリに記載しない。
