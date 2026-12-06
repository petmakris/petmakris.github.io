#!/usr/bin/env python3
"""Record every French word of the game with an Azure neural voice.   python3 record_audio.py [--limit N]

The game speaks only these recordings: a public page cannot hold an Azure key, so each word is
recorded once, here, and served as a file. A clip lives at audio/<lang>/<name>.mp3, where name is
clip_name(lang, word) below; the page computes the same name, so the word list can change without
renaming anything. A word whose clip exists is skipped, so running it again records only new words.

The key is `@secrets read azure-speech token` (the one école uses). The region comes from
AZURE_SPEECH_REGION, else switzerlandwest.
"""
import hashlib
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.sax.saxutils import escape

from build_game import SOURCES, load_words

ROOT = Path(__file__).parent
AUDIO = ROOT / "audio"
FORMAT = "audio-16khz-32kbitrate-mono-mp3"     # a single word is ~3-5 KB
VOICES = {"fr": ("fr-FR", "fr-FR-DeniseNeural")}   # only French is recorded; the other languages have no sound
RATE = "-10%"
WORKERS = 1                  # the key is shared with read-aloud elsewhere: leave Azure room for it
PAUSE = 0.5                  # seconds between clips, for the same reason


def clip_name(lang: str, word: str) -> str:
    """The file name for a word: the page builds the same one (clipName in game.template.html)."""
    return hashlib.sha1(f"{lang}|{word}".encode("utf-8")).hexdigest()[:12]


def ssml(lang: str, word: str) -> bytes:
    locale, voice = VOICES[lang]
    return (f"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='{locale}'>"
            f"<voice name='{voice}'><prosody rate='{RATE}'>{escape(word)}</prosody></voice></speak>").encode("utf-8")


def main() -> None:
    args = sys.argv[1:]
    if "--manifest" in args:
        return write_manifest()
    limit = None
    if "--limit" in args:
        i = args.index("--limit"); limit = int(args[i + 1]); del args[i:i + 2]
    langs = args or list(VOICES)
    key = subprocess.run(["@secrets", "read", "azure-speech", "token"], capture_output=True, text=True).stdout.strip()
    if not key:
        raise SystemExit("no Azure key from `@secrets read azure-speech token`")
    url = f"https://{os.environ.get('AZURE_SPEECH_REGION') or 'switzerlandwest'}.tts.speech.microsoft.com/cognitiveservices/v1"

    todo = []
    for lang in langs:
        (AUDIO / lang).mkdir(parents=True, exist_ok=True)
        words = load_words(SOURCES[lang])[:limit]
        todo += [(lang, w) for w, _ in words if not (AUDIO / lang / f"{clip_name(lang, w)}.mp3").exists()]
    print(f"{len(todo)} clips to record", flush=True)
    done = [0]
    lock = threading.Lock()
    t0 = time.time()

    def record(item):
        lang, word = item
        out = AUDIO / lang / f"{clip_name(lang, word)}.mp3"
        for attempt in range(8):
            req = urllib.request.Request(url, data=ssml(lang, word), method="POST", headers={
                "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": FORMAT, "User-Agent": "frequence-recorder"})
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                if len(data) < 500:
                    raise ValueError(f"clip too short ({len(data)} bytes)")
                tmp = out.with_suffix(".part"); tmp.write_bytes(data); tmp.replace(out)
                time.sleep(PAUSE)
                break
            except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ValueError) as e:
                code = getattr(e, "code", None)
                if code in (400, 401, 403):
                    raise SystemExit(f"{lang} {word!r}: Azure said {code}")
                time.sleep(min(60, 2 ** attempt))
        else:
            print(f"gave up: {lang} {word!r}", flush=True)
            return
        with lock:
            done[0] += 1
            if done[0] % 500 == 0 or done[0] == len(todo):
                rate = done[0] / (time.time() - t0)
                print(f"{done[0]}/{len(todo)}  {rate:.1f}/s  ~{(len(todo) - done[0]) / rate / 60:.0f} min left", flush=True)

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(record, todo))
    write_manifest()


def write_manifest() -> None:
    """audio/fr/index.json: every recorded word with its rank, English meaning and file, so another
    app (Tuna Tutor may reuse these clips) can use them without knowing the naming rule."""
    import json
    for lang in VOICES:
        locale, voice = VOICES[lang]
        words = []
        for rank, (w, en) in enumerate(load_words(SOURCES[lang]), 1):
            f = f"{clip_name(lang, w)}.mp3"
            if (AUDIO / lang / f).exists():
                words.append({"rank": rank, "word": w, "en": en, "file": f})
        (AUDIO / lang / "index.json").write_text(json.dumps({
            "voice": voice, "locale": locale, "rate": RATE, "format": FORMAT, "service": "Azure Speech",
            "name": "first 12 hex digits of sha1('<lang>|<word>')", "words": words}, ensure_ascii=False, indent=1) + "\n")
        print(f"audio/{lang}/index.json: {len(words)} words")


if __name__ == "__main__":
    main()
