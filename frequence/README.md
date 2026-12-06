# Fréquence — word-frequency vocabulary project

All the word-frequency work lives here:

- the **web game** (multi-language flashcards) served at the site root as
  `../index.html` → https://petmakris.github.io/
- the **French PDF reference** sheets (`build_pdf.py`)
- a small **phrases** sub-project (`phrases/`)

The source corpora are the per-language 50k frequency lists from the 2018
[FrequencyWords](https://github.com/hermitdave/FrequencyWords) subtitle dataset
(`*_50k.txt`, `word count` per line, ranked).

## Web game

```sh
make game          # or: python3 build_game.py   -> ../index.html
```

`build_game.py` bakes the per-language word lists (`data/translations*.txt`) into
the template and writes the Pages root `index.html`. It stamps a content hash
(`BUILD`, used for the page's self-update check) and an incremental `BUILD_NO`
(stored in `build_number.json`, bumps only when content changes). After building,
commit + push from the repo root; open tabs auto-reload to the new build.

Words are spoken only from recordings, never by the device or by Gemini, and only French is
recorded: Spanish, Greek and Italian show no 🔊 (RECORDED in the template). `make record`
(`record_audio.py`) records each French word once with Azure's fr-FR-DeniseNeural, 10% slower,
into `audio/fr/<name>.mp3`, where name is the first 12 hex
digits of `sha1("<lang>|<word>")`; the page builds the same name in `clipName()`. Clips that
exist are skipped, so after adding words to a list, run `make record` and commit the new files.
The key is `@secrets read azure-speech token`.
`audio/fr/index.json` lists every clip with its word, rank, meaning and the voice settings
(`python3 record_audio.py --manifest` rewrites it). Keep the clips: Tuna Tutor may reuse them.

```
game.template.html      the page (HTML/CSS/JS); __DATA__/__BUILD__/__BUILDNO__ placeholders
build_game.py           bakes data + template -> ../index.html
build_number.json       monotonic build counter + content hash (committed; don't hand-edit)
data/translations*.txt  `word = english` per line, frequency-ordered (fr/es/el/it)
record_audio.py         records each French word with Azure -> audio/fr/<name>.mp3
audio/fr/               one mp3 per French word (10,000 clips, committed)
make_explanations.py    stores a Gemini explanation of each French word -> explain/fr/
```

## Stored explanations

`make_explanations.py` stores, once, what the page's 💬 Explain shows for every French word: a
usage note and 6 example sentences with English, made by Gemini with the page's prompt and schema.

```sh
python3 make_explanations.py               # make every missing word (resumable)
python3 make_explanations.py --redo 12 345 # make these ranks again
```

They go to `explain/fr/000.json` … `099.json`, 100 words per file by rank (file N holds ranks
N*100+1 to N*100+100), each a JSON array of `{rank, word, usage, examples: [{fr, en}]}`.
`explain/fr/index.json` records the model, prompt, date and count. Each answer is checked
(6 examples, each with fr and en, the word in most of them) and redone up to 3 times.
Requests go one at a time, at most one a second; a daily-quota stop exits with code 3, and a
rerun carries on. The key is `@secrets read gemini-api` (or `$GEMINI_API_KEY`).
Keep these files: Tuna Tutor may reuse them.

## French PDF reference

Dense, colour-coded A4 sheets of the most common French words, ranked by
frequency — two A4 pages per "sheet" (~666 words), learned most-frequent-first.

```sh
make build           # sheet 1 -> out/french_0001-0666.pdf  (BAND=1 default)
make build BAND=2    # later sheets (need their data — see below)
make slice BAND=2    # write data/bandNN_words.txt for the data passes
make clean           # remove generated PDFs
```

Words are derived from `fr_50k.txt` on the fly (`slice_band.clean_words`); only
the generated glosses (`data/translations.txt`) and POS tags (`data/pos.txt`),
keyed by French word, are stored — so the game and the PDF share the one French
`translations.txt`.

**Producing the next sheet:** `make slice BAND=N`, then run `prompts/translate.md`
and `prompts/postag.md` over the emitted words (5 batches of 200), append the
results to `data/translations.txt` / `data/pos.txt`, then `make build BAND=N`.
`build_pdf.py` renders `?`/grey `OTHER` for any word missing from `data/`, so an
incomplete sheet still builds.

Encoding: Verb = blue (irregular underlined), Noun = black, Adjective = green,
Adverb = amber, Grammar/other = grey. Every 10 rows are striped for navigation.

## Layout

```
frequence/
  game.template.html  build_game.py  build_number.json   # web game
  build_pdf.py  slice_band.py  Makefile                  # French PDF tooling
  *_50k.txt                                               # source corpora (fr/es/el/it)
  data/         translations*.txt, pos.txt                # generated glosses + POS
  prompts/      translate.md, postag.md                   # LLM passes for new sheets
  phrases/      build_phrases.py + data + out             # phrases sub-project
  out/          rendered French PDFs
```
