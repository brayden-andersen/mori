#!/usr/bin/env python3
"""Add translations to tools/i18n/translations.json.

    python3 -I .claude/skills/mori-sandbox/scripts/add_translations.py new.tsv [more.tsv …]

Each line of a TSV file: English<TAB>Bahasa Indonesia<TAB>简体中文. Run it from the repository root.
Existing entries with the same English are replaced; the file stays sorted. Placeholders must match
the English: {#} numbers (in the same order), {1} {2} values (any order), {1=} drops an English-only
word ending. Afterwards run: python3 tools/i18n/build.py (it rejects mismatched placeholders).
"""
import json
import pathlib
import sys

T = pathlib.Path.cwd() / "tools/i18n/translations.json"
if not T.exists():
    sys.exit("Run this from the repository root (tools/i18n/translations.json not found).")
data = json.loads(T.read_text())
n = 0
for f in sys.argv[1:]:
    for ln, line in enumerate(pathlib.Path(f).read_text().splitlines(), 1):
        if not line.strip():
            continue
        parts = line.split("\t")
        if len(parts) != 3:
            sys.exit(f"{f}:{ln}: expected English<TAB>Indonesian<TAB>Chinese, got {len(parts)} columns: {line[:80]}")
        en, idn, zh = (p.strip() for p in parts)
        data[en] = {"id": idn, "zh": zh}
        n += 1
T.write_text(json.dumps(dict(sorted(data.items(), key=lambda kv: kv[0].lower())), indent=1, ensure_ascii=False) + "\n")
print(f"{n} lines added or updated; {len(data)} phrases in translations.json. Now run: python3 tools/i18n/build.py")
