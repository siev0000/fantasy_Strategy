# AGENTS.md

## Documentation source of truth

Before changing game behavior, read `docs/README.md` and follow its documentation priority.

For combat effects and skill changes affecting their visuals, check the relevant sources in both `fantasy_Strategy` and `MyMapCreater` per [戦闘エフェクトルール](docs/rules/ui/戦闘エフェクトルール.md).

## Context budget / targeted reading (2026-12-16)

- Read the applicable AGENTS.md and docs/README.md first. Treat README's linked documents as a routing list, not a list to read in full on every task. Preserve all task-specific mandatory reading and verification below.
- Do not dump `docs/tasks/CHATGPT_TASKS.md` or `docs/ALL_TASKS_UNIFIED.md` in full for routine startup, handoff, duplicate checks, implementation or task updates. Search both only when relevant; use exact task names, IDs, headings, keywords or linked issues, then read the matching section and necessary dependencies. A missed search is not proof of absence: refine the query before adding a task or concluding that a decision is missing.
- Before reading an unfamiliar large file, inspect its size and structure. For local searches, start with `rg -n -m 20 --max-columns 240 --max-columns-preview -e 'keyword' -- path/to/file.ext` or heading-only searches, then use the bounded READ helper in the file operations section (typically 40–100 lines per read). On Windows use equivalent PowerShell size/search commands if rg is unavailable. Expand ranges or repeat targeted searches as needed; avoid unbounded output and long minified or JSON lines.
- Use the same approach for large source files, logs, JSON, CSV, spreadsheet exports and handoffs: locate relevant symbols/records/sections first, retrieve necessary fields or ranges, and summarize bulk processing locally instead of printing all input/output to the model. Local tools may process whole files when required (validation, conversion, generation, editing); the limit is on material returned into model context, not on correct processing.
- Reuse previously inspected results within the same work when the file version and relevant state are unchanged. Check git status, relevant diffs and current file contents before editing; refresh only changed or newly relevant sections. Do not repeat full scans at each step or recursively load all linked documentation.
- Full-context audits or otherwise necessary broader reading are exceptions: identify the reason and scope, process in bounded sections, and retain all required safety checks and tests. Never omit an applicable rule or dependency solely to save tokens.
- Use `node scripts/codex-context.mjs --search "keyword" --scope tasks`, `--headings`, or `--open` for bounded, read-only lookup. Use `--scope chat` for ChatGPT requests; `--scope handoff --history` for historical handoffs. Use the reported line numbers to read the full relevant section; previews are not specifications. Unchecked items are candidates, not verified current status.
- Use `node scripts/codex-context.mjs --sections --scope tasks` for a live section index, `--sections --scope chat` for proposals, or `--sections --file "docs/CLASS_SKILL_RULES.md"` for a specification outline. Read one section with `--section LINE --file "docs/CLASS_SKILL_RULES.md"` and paginate with `--offset`. `--file` also supports `--search` and `--headings` for existing docs Markdown files. Always inspect governing rules, dependencies and omitted long lines when needed. The index is computed from the current files, never a second editable task list.
- Large specification roots may contain `spec-detail` routes to canonical sibling sections. `--file` searches and indexes the full registered specification family; `--section` and `--read` target the returned actual path. Mandatory reading includes applicable moved sections and shared rules. Preserve legacy headings and edit only the canonical body.
- The root `引き継ぎ.txt` is the current restart entry. Preserve the latest state of active workstreams and authoritative links; archive superseded history under `docs/history/handoff-YYYY-MM-DD.txt` (unique suffix if needed) without losing decisions or unresolved tasks. Avoid accumulating complete historical transcripts in the entry. Search the archive only for relevant work. Keep concurrent updates and the existing documentation index rules intact.
- Keep existing heading routes, task states, completion history and update-history tags intact. Unified task detail files `docs/ALL_TASKS_UNIFIED_*.md` are canonical; the root retains routing headings and ordered `task-detail` markers. Never remove a marker or completed item merely to reduce context. Search `--scope tasks`, edit the actual task body, and run `npm run check:update-history` after edits. The generator and CI read all registered parts.

When changing game behavior or UI presentation, agree on the exact specification and examples with the user before editing. Start implementation after the user confirms the specification.
For UI work, read `docs/rules/ui/GAME_UI_LAYOUT_RULES.md` first. Reuse shared components and icon assignments, compact headers, and independent responsive panes according to its common UI principles; avoid separate screen-specific copies of existing components.

**UI consistency is required for every UI task, including small fixes.** Before editing, identify the equivalent existing view and trace its renderer and styles. Use the user's reference view when provided. Reuse the same component, labels, order, formatting, icons, and states for the same or equivalent information. Pass screen-specific actions and permissions as options. Do not create a separate look-alike or override shared presentation locally. If a different presentation is necessary, explain why and obtain approval first. Before completion, check the affected call sites and CSS and report the shared component and any approved differences. See the common UI principles in `docs/rules/ui/GAME_UI_LAYOUT_RULES.md`.

For player-facing changes (features, rules, UI, balance, bug fixes), mark the existing completed item in `docs/ALL_TASKS_UNIFIED.md` or its registered detail file in the same implementation change: use a concise player-facing bold title ending with the implementation date and append a category tag at the end of the line. Example: `- [x] **編成画面の表示を改善（2026-12-14）**。実装詳細。 <!-- update-history: UI改善 -->`. Allowed categories: 機能追加 / 仕様変更 / UI改善 / バランス調整 / 不具合修正. Only tagged completed items are displayed; nested completed items are supported. For every newly added or edited completed checklist line, include the history tag or explicitly append `<!-- update-history-skip: reason -->` for non-player-facing work (including audit-only edits). Existing unchanged legacy lines are exempt. CI checks the push diff against its previous HEAD; do not add tags merely to pass CI for unimplemented work. Do not tag internal-only refactors, unimplemented plans, or unverified deployment dates. If an Issue is the task tracker, link it from a single completed item in the unified tasks. Do not duplicate the description in a separate history list. Vite generates `config/v39-update-history.json` automatically; it is ignored by Git and must not be hand-edited. Run `npm run check:update-history`; optional manual regeneration: `npm run generate:update-history`. Independent of spreadsheet-managed data.

The user verifies screen appearance and on-screen interactions. Skip browser UI checks, screenshot capture or review, and device-width checks unless the user explicitly requests them. Use relevant builds, lint checks, and non-UI tests for implementation verification.

For new combat-effect test skills, add the test actions to the existing スキル動作確認 units through `config/v39-skill-trigger-test.json` by default.

Before adding, reorganizing, or archiving documentation, read `docs/DOCUMENTATION_RULES.md`. Update an existing subsystem document instead of creating parallel current-spec memos. Regenerate `docs/INDEX.md` with `npm run docs:index` and validate with `npm run check:docs` after moving documents.

Record Codex implementation, investigation, and verification tasks in the relevant body linked from `docs/ALL_TASKS_UNIFIED.md` (or the linked issue). ChatGPT proposals and requests awaiting handoff belong in `docs/tasks/CHATGPT_TASKS.md` or its linked `CHATGPT_TASKS_*.md` case detail. Search `--scope chat` across all shards; edit the actual case body, not its old heading stub. See `docs/CHATGPT_GUIDE.md` for how to hand off an approved request and find its specification.

When changing spreadsheet-managed game data, read `docs/SPREADSHEET_DATA_WORKFLOW.md` before editing generated JSON. For these datasets, `@game_data` is the editing source and `data/source/export/json` is generated runtime data. Do not preserve legacy JSON-only fields that no longer exist in the spreadsheet.

### Spreadsheet-managed data and approved execution

The user authors and balances skills, affixes, equipment, classes and races in `@game_data`. Before any spreadsheet-managed design, proposal, registration, conversion or edit, read the applicable rules in [Codex detailed workflows — spreadsheet data](docs/development/CODEX_WORKFLOW.md#spreadsheet-managed-data-approval-and-execution) and `docs/SPREADSHEET_DATA_WORKFLOW.md`. The detailed 2026-12-16 approval boundaries, mandatory skill/affix/class references, export/live-read policy and readback checks remain mandatory; follow them before proposing as well as before editing.

For all work, distinguish approved specifications from recording, implementation, publication and verification. Inspect the latest approved decisions, authoritative definitions, relevant tasks and handoff. Do not request repeated approval for already-approved scope, correct source recording or necessary unchanged execution steps. Execute approved work through completion (edit, regeneration, validation, commit and readback where applicable); new or materially changed specifications, destructive edits and expanded scope still require approval. Check concurrent changes and stop only the blocked operation, reporting the exact blocker. Never manually edit generated JSON or publish incomplete runtime definitions.

When unit portrait / unit image generation or editing, read `docs/UNIT_PORTRAIT_GENERATION_RULES.md` before generating any image. Do not substitute older side-scroller pixel-art rules unless the user explicitly asks for side-scroller or pixel-art output.

When specifications conflict, use this order:

1. Current code / `data` / `config`
2. `docs/現状ゲーム仕様メモ.md`
3. Current subsystem rule documents
4. `docs/ALL_TASKS_UNIFIED.md`
5. Future-design notes
6. Old task notes / drafts / `progress.md`

Do not implement a rule only because it appears in `MEMO.md`, `NEXT_TASKS.md`, `RULE_TASKS.md`, a draft, or `progress.md`.
Treat `仮`, `暫定`, and unapproved future designs as proposals. `未実装` describes implementation state only: an explicitly approved specification remains confirmed even before code support. Distinguish approval, source recording, implementation, generated-data publication, and verification. Use the latest approved decision for future changes; current code remains the authority for actual behavior.
Update the relevant current document when a specification is intentionally changed.


## File operations

For PowerShell/bash UTF-8 no-BOM bounded reads and atomic writes, use the applicable [file operation helpers](docs/development/CODEX_WORKFLOW.md#file-operations-when-using-the-powershellbash-helpers). Preserve the define-before-use, dollar-sign and path conventions documented there.
