"""The irregular-verb section: its data, its forms, and its page rule."""
import json
import os
import tempfile

import build
import verbes

SRC, CONJ = verbes.load()
TENSE_KEYS = [k for k, _, _ in verbes.CELLS if k != "imperatif"]


def test_the_list_is_forty_to_fifty_verbs():
    n = len(SRC["verbs"]) + len(SRC["impersonnels"]["verbs"])
    assert 40 <= n <= 50, n


def test_every_verb_has_every_tense_in_six_persons():
    for v in SRC["verbs"]:
        c = CONJ[v["fr"]]
        for key in TENSE_KEYS:
            assert len(c["tenses"][key]) == 6, (v["fr"], key)
        assert len(c["imperatif"]) in (0, 3), v["fr"]
        assert c["pp"] and c["ppr"] and c["aux"] in ("avoir", "être")


def test_the_generated_tables_match_the_list():
    """conjugaisons.json is regenerated from verbes.json; a verb added to the
    list without `make verbes` would otherwise fail only at render time."""
    assert set(CONJ) == {v["fr"] for v in SRC["verbs"]}


def test_the_impersonal_block_fills_every_box():
    tenses = SRC["impersonnels"]["tenses"]
    want = set(TENSE_KEYS) | {"participes"}
    assert set(tenses) == want
    n = len(SRC["impersonnels"]["verbs"])
    assert all(len(rows) == n for rows in tenses.values())


def test_every_verb_and_every_like_has_its_greek():
    blank = [v["fr"] for v in SRC["verbs"] if not v.get("el", "").strip()]
    blank += [x["fr"] for v in SRC["verbs"] for x in v.get("like", [])
              if not x.get("el", "").strip()]
    blank += [v["fr"] for v in SRC["impersonnels"]["verbs"]
              if not v.get("el", "").strip()]
    assert not blank, blank


# Forms checked against a grammar, not against the conjugation library that
# generated the tables: the library is known to have holes (no present for
# falloir, apparaître on avoir), so the tables must agree with something else.
# (verb, tense key, person index 0-5) -> form
KNOWN = {
    ("être", "indicatif/présent", 4): "vous êtes",
    ("être", "subjonctif/présent", 3): "que nous soyons",
    ("être", "indicatif/passé-composé", 0): "j'ai été",
    ("avoir", "subjonctif/présent", 2): "qu'il ait",
    ("avoir", "indicatif/passé-simple", 3): "nous eûmes",
    ("faire", "indicatif/présent", 4): "vous faites",
    ("faire", "indicatif/présent", 5): "ils font",
    ("faire", "indicatif/futur-simple", 0): "je ferai",
    ("faire", "subjonctif/présent", 0): "que je fasse",
    ("aller", "indicatif/présent", 5): "ils vont",
    ("aller", "indicatif/futur-simple", 0): "j'irai",
    ("aller", "subjonctif/présent", 0): "que j'aille",
    ("aller", "subjonctif/présent", 3): "que nous allions",
    ("aller", "indicatif/passé-composé", 0): "je suis allé(e)",
    ("aller", "indicatif/passé-composé", 3): "nous sommes allé(e)s",
    ("pouvoir", "indicatif/présent", 0): "je peux",
    ("pouvoir", "indicatif/futur-simple", 0): "je pourrai",
    ("pouvoir", "subjonctif/présent", 0): "que je puisse",
    ("dire", "indicatif/présent", 4): "vous dites",
    ("vouloir", "indicatif/présent", 5): "ils veulent",
    ("vouloir", "conditionnel/présent", 0): "je voudrais",
    ("vouloir", "subjonctif/présent", 0): "que je veuille",
    ("vouloir", "subjonctif/présent", 3): "que nous voulions",
    ("savoir", "indicatif/futur-simple", 0): "je saurai",
    ("savoir", "subjonctif/présent", 0): "que je sache",
    ("devoir", "indicatif/présent", 5): "ils doivent",
    ("devoir", "indicatif/passé-composé", 0): "j'ai dû",
    ("voir", "indicatif/futur-simple", 0): "je verrai",
    ("voir", "subjonctif/présent", 3): "que nous voyions",
    ("venir", "indicatif/présent", 5): "ils viennent",
    ("venir", "indicatif/futur-simple", 0): "je viendrai",
    ("venir", "indicatif/passé-simple", 2): "il vint",
    ("venir", "indicatif/passé-composé", 0): "je suis venu(e)",
    ("prendre", "indicatif/présent", 5): "ils prennent",
    ("prendre", "subjonctif/présent", 3): "que nous prenions",
    ("prendre", "indicatif/passé-composé", 0): "j'ai pris",
    ("tenir", "indicatif/futur-simple", 0): "je tiendrai",
    ("partir", "indicatif/présent", 0): "je pars",
    ("suivre", "indicatif/présent", 0): "je suis",
    ("mettre", "indicatif/passé-composé", 0): "j'ai mis",
    ("croire", "indicatif/présent", 3): "nous croyons",
    ("croire", "subjonctif/présent", 3): "que nous croyions",
    ("connaître", "indicatif/présent", 2): "il connaît",
    ("mourir", "indicatif/présent", 0): "je meurs",
    ("mourir", "indicatif/futur-simple", 0): "je mourrai",
    ("mourir", "indicatif/passé-composé", 2): "il est mort",
    ("vivre", "indicatif/passé-composé", 0): "j'ai vécu",
    ("boire", "indicatif/présent", 3): "nous buvons",
    ("boire", "indicatif/présent", 5): "ils boivent",
    ("courir", "indicatif/futur-simple", 0): "je courrai",
    ("lire", "indicatif/passé-composé", 0): "j'ai lu",
    ("envoyer", "indicatif/futur-simple", 0): "j'enverrai",
    ("ouvrir", "indicatif/passé-composé", 0): "j'ai ouvert",
    ("écrire", "indicatif/présent", 3): "nous écrivons",
    ("recevoir", "indicatif/présent", 0): "je reçois",
    ("recevoir", "indicatif/présent", 5): "ils reçoivent",
    ("valoir", "indicatif/présent", 2): "il vaut",
    ("valoir", "indicatif/futur-simple", 2): "il vaudra",
    ("valoir", "subjonctif/présent", 2): "qu'il vaille",
    ("conduire", "indicatif/passé-composé", 0): "j'ai conduit",
    ("rire", "indicatif/imparfait", 3): "nous riions",
    ("craindre", "indicatif/présent", 3): "nous craignons",
    ("prévoir", "indicatif/futur-simple", 0): "je prévoirai",
    ("naître", "indicatif/passé-composé", 0): "je suis né(e)",
    ("naître", "indicatif/passé-simple", 2): "il naquit",
    ("fuir", "indicatif/présent", 3): "nous fuyons",
    ("s'asseoir", "indicatif/présent", 0): "je m'assieds",
    ("s'asseoir", "indicatif/présent", 3): "nous nous asseyons",
    ("s'asseoir", "indicatif/passé-composé", 0): "je me suis assis(e)",
    ("interdire", "indicatif/présent", 4): "vous interdisez",
    ("convaincre", "indicatif/présent", 3): "nous convainquons",
    ("résoudre", "indicatif/présent", 0): "je résous",
    ("résoudre", "indicatif/passé-composé", 0): "j'ai résolu",
    ("rompre", "indicatif/présent", 2): "il rompt",
    ("conclure", "indicatif/passé-composé", 0): "j'ai conclu",
    ("accueillir", "indicatif/futur-simple", 0): "j'accueillerai",
}

KNOWN_IMPERATIVE = {
    "être": ["sois", "soyons", "soyez"],
    "avoir": ["aie", "ayons", "ayez"],
    "savoir": ["sache", "sachons", "sachez"],
    "aller": ["va", "allons", "allez"],
    "dire": ["dis", "disons", "dites"],
    "faire": ["fais", "faisons", "faites"],
    "s'asseoir": ["assieds-toi", "asseyons-nous", "asseyez-vous"],
    "pouvoir": [],
}

KNOWN_PARTICIPLE = {
    "être": "été", "avoir": "eu", "naître": "né", "mourir": "mort",
    "s'asseoir": "assis", "ouvrir": "ouvert", "devoir": "dû", "vivre": "vécu",
}


def test_the_tables_agree_with_a_grammar():
    wrong = [f"{v} {k}[{i}]: {CONJ[v]['tenses'][k][i]!r}, want {want!r}"
             for (v, k, i), want in KNOWN.items()
             if CONJ[v]["tenses"][k][i] != want]
    wrong += [f"{v} imperatif: {CONJ[v]['imperatif']}"
              for v, want in KNOWN_IMPERATIVE.items()
              if CONJ[v]["imperatif"] != want]
    wrong += [f"{v} pp: {CONJ[v]['pp']}" for v, want in KNOWN_PARTICIPLE.items()
              if CONJ[v]["pp"] != want]
    assert not wrong, "\n".join(wrong)


def test_the_auxiliaries():
    etre = {v for v, c in CONJ.items() if c["aux"] == "être"}
    assert etre == {"aller", "venir", "partir", "mourir", "naître", "s'asseoir"}


def test_the_index_lists_every_verb_and_every_like():
    h = verbes.index_html(SRC)
    names = [v["fr"] for v in SRC["verbs"]]
    names += [x["fr"] for v in SRC["verbs"] for x in v.get("like", [])]
    names += [v["fr"] for v in SRC["impersonnels"]["verbs"]]
    missing = [n for n in names if f"<b>{verbes._e(n)}</b>" not in h]
    assert not missing, missing


_LAYOUT = {}


def _layout():
    """Build a one-card book with the real verb section; return the packing."""
    with tempfile.TemporaryDirectory() as d:
        cd = os.path.join(d, "cards"); os.makedirs(cd)
        json.dump({"id": "c", "tier": 1, "order": 1, "title_fr": "Groupe",
                   "title_el": "ομάδα", "accent": "#B5531F",
                   "items": [{"fr": "mot", "el": "λέξη", "key": "on_box"}]},
                  open(os.path.join(cd, "c.json"), "w", encoding="utf-8"),
                  ensure_ascii=False)
        html_path, _ = build.build(cd, os.path.join(d, "out"),
                                   verbs_dir=verbes.DATA)
        import topdf
        if not _LAYOUT:
            _LAYOUT.update(topdf.render(html_path, os.path.join(d, "again.pdf")))
        return _LAYOUT


def test_no_form_is_wider_than_its_box():
    assert _layout()["overflow"] == []


def test_a_page_holds_only_whole_verbs_and_no_more_fit():
    """The reader's rule. Every block fits its page whole, and the first block
    of the next page would NOT have fitted in what was left — so the space
    left over is less than a verb, and it is spent as notes between them."""
    lay = _layout()
    H, gap, pages = lay["page"], lay["gap"], lay["pages"]
    assert pages
    for i, pg in enumerate(pages):
        used = sum(pg) + gap * (len(pg) - 1)
        assert used <= H, f"page {i} overflows: {used:.0f} > {H:.0f}"
        if i + 1 < len(pages):
            nxt = pages[i + 1][0]
            assert used + gap + nxt > H, (
                f"page {i} had room for the next block "
                f"({H - used:.0f}px left, it needed {nxt + gap:.0f})")
    # A verb is just under half a page, so the steady state is two per page.
    verb_pages = pages[1:-2]
    assert all(len(pg) == 2 for pg in verb_pages), [len(p) for p in pages]


def _parts(verb, key, i):
    import conjparts
    c = CONJ[verb]
    rows = c["imperatif"] if key == "imperatif" else c["tenses"][key]
    p = conjparts.parse(rows[i], key, i, verb,
                        conjparts.reference_stems(verb, c))
    return (p["que"], p["pron"], p["refl"], p["aux"],
            p["stem"], p["end"], p["agr"], p["tail"], p["irr"])


def test_a_form_splits_into_its_columns():
    """What the page draws in which column, and what it marks irregular."""
    assert _parts("prendre", "indicatif/présent", 3) == \
        ("", "nous", "", "", "pren", "ons", "", "", True)
    assert _parts("prendre", "indicatif/imparfait", 3) == \
        ("", "nous", "", "", "pren", "ions", "", "", False)
    assert _parts("aller", "indicatif/futur-simple", 0) == \
        ("", "j'", "", "", "ir", "ai", "", "", True)
    assert _parts("aller", "subjonctif/passé", 3) == \
        ("que", "nous", "", "soyons", "all", "é", "(e)s", "", False)
    assert _parts("s'asseoir", "indicatif/passé-composé", 1) == \
        ("", "tu", "t'", "es", "assis", "", "(e)", "", True)
    assert _parts("s'asseoir", "imperatif", 0) == \
        ("", "", "", "", "assied", "s", "", "-toi", True)
    assert _parts("partir", "indicatif/passé-composé", 5) == \
        ("", "ils", "", "sont", "part", "i", "s", "", False)
    assert _parts("voir", "indicatif/passé-composé", 0) == \
        ("", "j'", "", "ai", "v", "u", "", "", False)
    assert _parts("prendre", "indicatif/passé-composé", 0) == \
        ("", "j'", "", "ai", "pris", "", "", "", True)


def test_a_clipped_tense_header_fails_the_overflow_check():
    """The check reads the .th headers too: with an absurdly large Greek gloss
    every header is cut by its box, and the report must say so."""
    import topdf
    with tempfile.TemporaryDirectory() as d:
        cd = os.path.join(d, "cards"); os.makedirs(cd)
        json.dump({"id": "c", "tier": 1, "order": 1, "title_fr": "Groupe",
                   "title_el": "ομάδα", "accent": "#B5531F",
                   "items": [{"fr": "mot", "el": "λέξη", "key": "on_box"}]},
                  open(os.path.join(cd, "c.json"), "w", encoding="utf-8"),
                  ensure_ascii=False)
        html_path, _ = build.build(cd, os.path.join(d, "out"),
                                   verbs_dir=verbes.DATA)
        html = open(html_path, encoding="utf-8").read().replace(
            "</style>", ".th .gr{font-size:30pt}</style>", 1)
        open(html_path, "w", encoding="utf-8").write(html)
        lay = topdf.render(html_path, os.path.join(d, "x.pdf"))
    assert lay["overflow"], "a clipped header went unnoticed"


def test_the_index_prints_page_numbers_of_the_head_verbs():
    """Two-pass render: the index number is the printed page, not the verb's."""
    import re
    import topdf
    with tempfile.TemporaryDirectory() as d:
        cd = os.path.join(d, "cards"); os.makedirs(cd)
        json.dump({"id": "c", "tier": 1, "order": 1, "title_fr": "Groupe",
                   "title_el": "ομάδα", "accent": "#B5531F",
                   "items": [{"fr": "mot", "el": "λέξη", "key": "on_box"}]},
                  open(os.path.join(cd, "c.json"), "w", encoding="utf-8"),
                  ensure_ascii=False)
        _, pdf = build.build(cd, os.path.join(d, "out"), verbs_dir=verbes.DATA)
        import subprocess
        total = topdf.page_count(pdf)
        text = subprocess.run(["pdftotext", "-layout", "-f", str(total), "-l", str(total),
                               pdf, "-"], capture_output=True, text=True).stdout
    assert "ο αριθμός είναι η σελίδα" in text
    assert re.search(r"abattre\s+γκρεμίζω\s+(\d+)", text)
    first = int(re.search(r"abattre\s+γκρεμίζω\s+(\d+)", text).group(1))
    assert 1 < first < total, first   # a page of this book, not a verb number
