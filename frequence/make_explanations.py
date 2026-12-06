#!/usr/bin/env python3
"""Make one stored explanation for every French word in Fréquence.

Each word in data/translations.txt gets what the page's 💬 Explain button shows:
a short usage note and 6 example sentences, each with its English translation.
The prompt and the JSON schema are the ones in game.template.html (fetchExplain).

Output: explain/fr/000.json … 099.json, 100 words per file by rank (file N holds
ranks N*100+1 … N*100+100), each a JSON array of
  {"rank", "word", "usage", "examples": [{"fr", "en"} × 6]}
in rank order, plus explain/fr/index.json (model, prompt, date, count).

Resumable: a word already stored is skipped. Run it again after a stop.

  python3 make_explanations.py                  # make every missing word
  python3 make_explanations.py --redo 12 345    # make these ranks again
  python3 make_explanations.py --index          # only rewrite index.json

The key comes from $GEMINI_API_KEY, else from `@secrets read gemini-api`.
Requests go one at a time, at most one a second. A 429 or 503 backs off and
retries. A daily-quota 429 saves everything and exits with code 3.
"""

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORDS = ROOT / "data" / "translations.txt"
OUT = ROOT / "explain" / "fr"
PER_FILE = 100
MODEL = "gemini-flash-lite-latest"
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MIN_GAP = 1.0          # seconds between request starts
TRIES = 3              # attempts per word before keeping the best answer

# The same text as fetchExplain() in game.template.html, with LANGS.fr.english = "French".
PROMPT = ('You are a concise {lang} tutor helping an English speaker. For the {lang} word "{w}" '
          '(English: {t}), write a short usage note (1-2 sentences covering meaning, register, and any '
          'gotchas) and 6 short, natural example sentences. Return JSON.')

GENERATION_CONFIG = {
    "temperature": 0.4,
    "maxOutputTokens": 1200,
    "responseMimeType": "application/json",
    "responseSchema": {
        "type": "object",
        "properties": {
            "usage": {"type": "string"},
            "examples": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {"fr": {"type": "string"}, "en": {"type": "string"}},
                    "required": ["fr", "en"],
                },
            },
        },
        "required": ["usage", "examples"],
    },
}


class DailyQuota(Exception):
    pass


def load_words():
    words = []
    for line in WORDS.read_text(encoding="utf-8").splitlines():
        word, _, trans = line.strip().partition(" = ")
        if word.strip() and trans.strip():
            words.append((word.strip(), trans.strip()))
    return words


def get_key():
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        key = subprocess.run(["zsh", "-lc", "@secrets read gemini-api"], capture_output=True,
                             text=True, check=True).stdout.strip()
    return key


def file_path(n):
    return OUT / f"{n:03d}.json"


def load_done(words):
    """rank -> stored entry, for every stored entry whose word still matches the list."""
    done = {}
    for path in sorted(OUT.glob("[0-9][0-9][0-9].json")):
        for e in json.loads(path.read_text(encoding="utf-8")):
            r = e.get("rank")
            if isinstance(r, int) and 1 <= r <= len(words) and words[r - 1][0] == e.get("word"):
                done[r] = e
    return done


def save_file(n, done):
    entries = [done[r] for r in range(n * PER_FILE + 1, (n + 1) * PER_FILE + 1) if r in done]
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = file_path(n).with_suffix(".tmp")
    tmp.write_text(json.dumps(entries, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    tmp.replace(file_path(n))


def fold(s):
    s = unicodedata.normalize("NFD", s.lower().replace("’", "'"))
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def has_word(word, sentence):
    """True if the sentence holds the word or an obvious form of it."""
    w, s = fold(word).strip("'"), fold(sentence)
    tokens = re.findall(r"[a-z0-9]+", s)
    if len(w) <= 3:
        return w in tokens or (w + "'") in s or w in s.split()
    if w in s:
        return True
    stem = w[:max(3, len(w) - 3)]                      # plural, gender, a regular conjugation
    return any(t.startswith(stem) for t in tokens)


def check(word, data):
    """Return a list of problems with one answer; empty means it passes."""
    problems = []
    if not isinstance(data, dict):
        return ["not a JSON object"]
    if not isinstance(data.get("usage"), str) or not data["usage"].strip():
        problems.append("empty usage")
    ex = data.get("examples")
    if not isinstance(ex, list) or len(ex) != 6:
        problems.append(f"{len(ex) if isinstance(ex, list) else 'no'} examples, not 6")
        ex = ex if isinstance(ex, list) else []
    for e in ex:
        if not (isinstance(e, dict) and isinstance(e.get("fr"), str) and e["fr"].strip()
                and isinstance(e.get("en"), str) and e["en"].strip()):
            problems.append("an example lacks fr or en")
            break
    hits = sum(1 for e in ex if isinstance(e, dict) and has_word(word, str(e.get("fr", ""))))
    if hits < 4:
        problems.append(f"word in {hits} of {len(ex)} examples")
    return problems


_last = [0.0]
VERSIONS = set()     # modelVersion values Google reported


def ask(key, model, word, trans):
    """One request, with polite pacing and back-off. Returns the parsed JSON (or raises)."""
    body = json.dumps({
        "contents": [{"parts": [{"text": PROMPT.format(lang="French", w=word, t=trans)}]}],
        "generationConfig": GENERATION_CONFIG,
    }).encode()
    wait = 20
    for attempt in range(12):
        gap = MIN_GAP - (time.time() - _last[0])
        if gap > 0:
            time.sleep(gap)
        _last[0] = time.time()
        req = urllib.request.Request(ENDPOINT.format(model=model), data=body, headers={
            "x-goog-api-key": key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                j = json.loads(res.read())
        except urllib.error.HTTPError as e:
            text = e.read().decode(errors="replace")
            if e.code == 429 and re.search(r"PerDay|per day|daily", text, re.I):
                raise DailyQuota(text[:800])
            if e.code in (429, 500, 502, 503, 504):
                print(f"  {e.code}, waiting {wait}s", flush=True)
                time.sleep(wait)
                wait = min(wait * 2, 900)
                continue
            raise RuntimeError(f"HTTP {e.code}: {text[:400]}")
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            print(f"  network: {e}, waiting {wait}s", flush=True)
            time.sleep(wait)
            wait = min(wait * 2, 900)
            continue
        if j.get("modelVersion"):
            VERSIONS.add(j["modelVersion"])
        parts = (j.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        if not text:
            raise ValueError("empty response")
        return json.loads(text)
    raise RuntimeError("gave up after repeated 429/5xx")


def make_one(key, model, rank, word, trans):
    """Up to TRIES attempts; returns (entry, problems of the kept answer)."""
    best, best_problems = None, None
    for _ in range(TRIES):
        try:
            data = ask(key, model, word, trans)
            problems = check(word, data)
        except (ValueError, RuntimeError) as e:
            data, problems = None, [str(e)[:200]]
        if data is not None and (best is None or len(problems) < len(best_problems)):
            best, best_problems = data, problems
        if not problems:
            break
    if best is None:
        return None, best_problems or ["no answer"]
    entry = {"rank": rank, "word": word, "usage": best["usage"].strip(),
             "examples": [{"fr": e["fr"].strip(), "en": e["en"].strip()}
                          for e in best.get("examples", [])
                          if isinstance(e, dict) and e.get("fr") and e.get("en")]}
    return entry, best_problems


def write_index(words, done, model, made_with):
    index = {
        "language": "fr",
        "count": len(done),
        "words": len(words),
        "files": f"000.json … {(len(words) - 1) // PER_FILE:03d}.json, {PER_FILE} words each by rank",
        "model": model,
        "model_versions": made_with,
        "prompt": PROMPT.replace("{lang}", "French"),
        "generation_config": GENERATION_CONFIG,
        "date": datetime.date.today().isoformat(),
        "made_by": "frequence/make_explanations.py",
        "source": "frequence/data/translations.txt",
    }
    old = OUT / "index.json"
    if old.exists():
        prev = json.loads(old.read_text(encoding="utf-8"))
        index = {**prev, **{k: v for k, v in index.items() if k != "model_versions"},
                 "model_versions": sorted(set(prev.get("model_versions", [])) | set(made_with))}
    old.write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--redo", type=int, nargs="*", default=[], help="ranks to make again")
    ap.add_argument("--limit", type=int, default=0, help="stop after this many words")
    ap.add_argument("--index", action="store_true", help="only rewrite index.json")
    ap.add_argument("--log", default=None, help="append words that kept a problem to this file")
    args = ap.parse_args()

    words = load_words()
    done = load_done(words)
    for r in args.redo:
        done.pop(r, None)
    if args.index:
        write_index(words, done, args.model, [])
        return 0

    todo = [r for r in range(1, len(words) + 1) if r not in done]
    if args.limit:
        todo = todo[:args.limit]
    print(f"{len(done)} stored, {len(todo)} to make with {args.model}", flush=True)
    key = get_key()
    t0, flagged = time.time(), 0
    try:
        for i, rank in enumerate(todo, 1):
            word, trans = words[rank - 1]
            entry, problems = make_one(key, args.model, rank, word, trans)
            if entry is None:
                print(f"#{rank} {word}: FAILED {problems}", flush=True)
            else:
                done[rank] = entry
                save_file((rank - 1) // PER_FILE, done)
            if problems:
                flagged += 1
                if args.log:
                    with open(args.log, "a", encoding="utf-8") as f:
                        f.write(json.dumps({"rank": rank, "word": word, "problems": problems},
                                           ensure_ascii=False) + "\n")
            if i % 50 == 0 or i == len(todo):
                rate = (time.time() - t0) / i
                print(f"{i}/{len(todo)} (#{rank} {word}), {rate:.1f}s each, "
                      f"{flagged} kept a problem, {len(done)} stored", flush=True)
    except DailyQuota as e:
        print(f"DAILY QUOTA at {datetime.datetime.now().isoformat(timespec='minutes')}: {e}", flush=True)
        write_index(words, done, args.model, sorted(VERSIONS))
        return 3
    write_index(words, done, args.model, sorted(VERSIONS))
    return 0


if __name__ == "__main__":
    sys.exit(main())
