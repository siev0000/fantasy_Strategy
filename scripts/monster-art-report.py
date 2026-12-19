"""Read-only monster inventory. Only output/v39-monster-art is written."""
import base64
import csv
import hashlib
import io
import json
import subprocess
import sys
from collections import defaultdict
from functools import lru_cache
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow が必要です。python -m pip install Pillow")

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "assets/images"
SHEETS = "units/1ファイルまとめ/"
OUT = ROOT / "output/v39-monster-art"
RESULT = "画像チェック結果.json"


def inventory():
    proc = subprocess.run(["node", "scripts/monster-art-inventory.mjs"], cwd=ROOT,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode:
        sys.exit(proc.stderr.decode("utf8", "replace")[-1800:] or "画像情報の取得失敗")
    return json.loads(proc.stdout)


@lru_cache(maxsize=12)
def sheet(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


@lru_cache(maxsize=None)
def inspect_frame(relative, slot, columns, rows):
    path = (IMAGES / relative).resolve()
    if not path.is_relative_to(IMAGES.resolve()) or not path.is_file():
        return "ファイルなし", "", ""
    try:
        image = sheet(path)
        if slot is not None:
            if not isinstance(slot, int) or not 1 <= slot <= columns * rows:
                return "番号不正", "", ""
            w, h = image.size
            y, x = divmod(slot - 1, columns)
            image = image.crop((x*w//columns, y*h//rows, (x+1)*w//columns, (y+1)*h//rows))
        if not image.getchannel("A").getbbox():
            return "透明な空枠", "", ""
        digest = hashlib.sha256(image.tobytes()).hexdigest()
        preview = image.copy()
        preview.thumbnail((96, 96))
        data = io.BytesIO()
        preview.save(data, "PNG")
        return "", digest, base64.b64encode(data.getvalue()).decode()
    except (OSError, ValueError):
        return "画像読込不可", "", ""


def audit(data):
    records = defaultdict(lambda: {"sources": set(), "registered": set(), "matches": set(),
                                   "display": [], "issues": set(), "shared": set(), "hashes": {}})
    pictures, uses = {}, defaultdict(set)

    def frame(rec, path, slot=None, cols=4, rows=3):
        key = path + (f" #{slot} ({cols}×{rows})" if slot is not None else "")
        error, digest, preview = inspect_frame(path, slot, cols, rows)
        if error:
            rec["issues"].add(error + " " + key)
        else:
            pictures[key] = preview
            rec["hashes"][key] = digest
        return key

    expected = defaultdict(set)
    for row in data["registered"]:
        n = row["name"]
        rec = records[n]
        rec["sources"].add(row["source"] + ("・構成あり" if row["composition"] else "・画像のみ"))
        f, s = row.get("fileName"), row.get("slotNumber")
        if not f and s is None:
            continue
        if not f or type(s) is not int:
            rec["issues"].add("画像指定不完全 " + str((f, s)))
            continue
        columns = row["columns"]
        expected[n].add((f, s, row["byLevel"], columns))
        rec["registered"].add(frame(rec, SHEETS+f, s, columns))
        if row["byLevel"]:
            for offset in range(1, 4):
                frame(rec, SHEETS+f, s+offset, columns)
        if len(expected[n]) > 1:
            rec["issues"].add("同名登録競合")

    for ref in data["dedicated"]:
        if ref["name"] in records:
            rec = records[ref["name"]]
            grid = ref.get("grid", {})
            rec["matches"].add(frame(rec, SHEETS+ref["fileName"], ref["slotNumber"],
                                     grid.get("columns", 4), grid.get("rows", 3)))
    for path in IMAGES.rglob("*"):
        if path.stem in records and path.suffix.lower() in {".png", ".webp", ".jpg", ".jpeg", ".gif", ".avif"}:
            rel = path.relative_to(IMAGES).as_posix()
            if rel.startswith(("units/", "illust/")) and not rel.startswith(SHEETS):
                rec = records[path.stem]
                rec["matches"].add(frame(rec, rel))

    for item in data["portraits"]:
        name, level = item["name"], item["level"]
        rec = records[name]
        if item["type"] in ("none", "icon"):
            actual = "アイコン" if item["type"] == "icon" else "画像なし"
            rec["issues"].add(actual)
        else:
            path = SHEETS+item["fileName"] if item.get("fileName") else item.get("path", "")
            path = path.replace("\\", "/").split("assets/images/")[-1]
            actual = frame(rec, path, item.get("slotNumber"), item.get("columns", 4), item.get("rows", 3))
            uses[actual].add(name)
        rec["display"].append({"level": level, "art": actual, "boxes": sorted(set(item["boxes"]))})
        offset = sum(level >= threshold for threshold in (15, 30, 45))
        valid = {SHEETS+f+f" #{s+(offset if linked else 0)} ({cols}×3)" for f, s, linked, cols in expected[name]}
        if valid and actual not in valid:
            rec["issues"].add(f"Lv{level} 登録枠と相違")
        if rec["matches"] and actual not in rec["matches"] and actual not in valid:
            rec["issues"].add("同名素材未使用")

    for group in uses.values():
        if len(group) > 1:
            for n in group:
                records[n]["shared"].update(group - {n})
    for rec in records.values():
        if rec["shared"]:
            rec["issues"].add("画像共有")
        if not rec["display"] and not rec["registered"] and not rec["matches"]:
            rec["issues"].add("ガチャ外・画像指定なし")
        missing = any(x["art"] not in rec["hashes"] for x in rec["display"])
        available = (rec["matches"] | rec["registered"]) & rec["hashes"].keys()
        if missing:
            rec["action"] = "既存素材確認" if available else "新規制作候補"
        elif rec["shared"] and not available:
            rec["action"] = "専用化検討"
        else:
            rec["action"] = "要確認" if rec["issues"] else "指摘なし"
        rec["display"].sort(key=lambda x: (x["level"], x["art"]))
        for k, v in rec.items():
            if isinstance(v, set):
                rec[k] = sorted(v)
    return dict(sorted(records.items())), pictures

def render(records, pictures, delta, counts):
    def picture(key):
        thumb = f'<img loading="lazy" src="data:image/png;base64,{pictures[key]}">' if key in pictures else ""
        return f'<div>{thumb}{escape(key.removeprefix(SHEETS))}</div>'

    html = ['''<!doctype html><html lang="ja"><meta charset="utf-8"><title>モンスター画像チェック</title>
<style>body{background:#11232c;color:#e8f2f4;font:16px sans-serif;margin:2%}
table{width:100%;border-collapse:collapse}td,th{padding:12px;border-bottom:1px solid #41606a;text-align:left}
thead,nav{position:sticky;background:#163440;top:0}nav{padding:12px}thead{top:52px}th{color:#8de1dd}
img{display:block;margin:auto}td div{font-size:13px;margin-bottom:10px;overflow-wrap:anywhere}
input,select{font:inherit;max-width:42vw}small{display:block;color:#ffcf84}</style>
<h1>モンスター画像チェック</h1>''', escape(counts),
        '<p>ガチャは排出時のLvで比較。登録は基準枠。共有・同名素材は確認候補です。ガチャ外は登録とファイルのみ照合します。</p>',
        '<p>前回から削除　'+escape("、".join(delta["removed"]) or "なし")+'</p>',
        '<nav><input placeholder="名前・素材・指摘を検索"><select><option value="">全件</option>']
    for label in ["差分", "ガチャ", "新規制作候補", "専用化検討", "既存素材確認", "要確認", "画像共有", "登録枠と相違"]:
        html.append(f'<option>{label}</option>')
    html.append('</select></nav><table><thead><tr><th>個体</th><th>ガチャ表示</th><th>登録</th><th>同名素材・対応表</th><th>指摘／共有相手</th></tr></thead><tbody>')
    for name, rec in records.items():
        change = "追加" if name in delta["added"] else "変更" if name in delta["changed"] else ""
        tags = ("差分 " if change else "") + ("ガチャ " if rec["display"] else "") + rec["action"]+" "+" ".join(rec["issues"])
        display = "".join(f'<div title="{escape("、".join(d["boxes"]))}">Lv{d["level"]}{picture(d["art"])}</div>' for d in rec["display"])
        html.append(f'<tr data-tags="{escape(tags)}"><th>{escape(name)}<small>{change} {rec["action"]}</small></th>'
                    f'<td>{display or "対象外"}</td><td>{"".join(map(picture,rec["registered"]))}</td>'
                    f'<td>{"".join(map(picture,rec["matches"]))}</td><td>{escape("、".join(rec["issues"]))}'
                    f'<br>{escape("、".join(rec["shared"]))}</td></tr>')
    html.append('''</tbody></table><script>
const q=document.querySelector("input"),s=document.querySelector("select");
q.oninput=s.onchange=()=>document.querySelectorAll("tbody tr").forEach(r=>{
 r.hidden=!r.dataset.tags.includes(s.value)||!r.textContent.includes(q.value.trim());
});
</script></html>''')
    return "".join(html)


def csv_cell(value):
    return "'"+value if value.startswith(("=", "+", "-", "@")) else value


def main():
    records, pictures = audit(inventory())
    OUT.mkdir(parents=True, exist_ok=True)
    last = OUT / RESULT
    old = json.loads(last.read_text(encoding="utf8"))["records"] if last.exists() else {}
    delta = {"added": sorted(records.keys()-old.keys()), "removed": sorted(old.keys()-records.keys()),
             "changed": sorted(n for n in records.keys() & old.keys() if records[n] != old[n])}
    counts = f"登録 {len(records)}　ガチャ {sum(bool(r['display']) for r in records.values())}"
    for label in ("新規制作候補", "既存素材確認", "専用化検討", "要確認"):
        counts += f"　{label} {sum(r['action']==label for r in records.values())}"
    counts += "　" + ("初回集計" if not last.exists() else
                     f"追加 {len(delta['added'])}　変更 {len(delta['changed'])}　削除 {len(delta['removed'])}")
    with TemporaryDirectory(dir=OUT) as tmp:
        folder = Path(tmp)
        for file in ("画像不足.csv", "画像不一致.csv"):
            with (folder/file).open("w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(["個体", "対応", "指摘", "表示", "登録", "同名素材", "共有相手", "出典"])
                for name, rec in records.items():
                    if file == "画像不足.csv":
                        if rec["action"] not in ("新規制作候補", "既存素材確認", "専用化検討") and not any(
                                i.startswith(("ファイルなし", "透明な空枠", "画像読込不可", "ガチャ外")) for i in rec["issues"]):
                            continue
                    elif not rec["issues"] or set(rec["issues"]) <= {"アイコン", "画像なし", "ガチャ外・画像指定なし"}:
                        continue
                    views = [f"Lv{x['level']} {x['art']}" for x in rec["display"]]
                    writer.writerow(map(csv_cell, [name, rec["action"], "、".join(rec["issues"]), "、".join(views),
                        *("、".join(rec[k]) for k in ("registered", "matches", "shared", "sources"))]))
        (folder/"画像チェック.html").write_text(render(records, pictures, delta, counts), encoding="utf8")
        (folder/RESULT).write_text(json.dumps({"summary": counts, "delta": delta, "records": records},
                                             ensure_ascii=False, indent=2), encoding="utf8")
        # Commit the comparison baseline last, even if an open spreadsheet blocks a CSV.
        for file in ("画像不足.csv", "画像不一致.csv", "画像チェック.html", RESULT):
            (folder/file).replace(OUT/file)
    print(counts)
    print(OUT/"画像チェック.html")


if __name__ == "__main__":
    main()
