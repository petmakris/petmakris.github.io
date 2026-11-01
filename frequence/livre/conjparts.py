#!/usr/bin/env python3
"""Cut a conjugated form into the parts the page shows in separate columns.

    "que nous soyons allé(e)s" -> que | nous | soyons | all + é | (e)s

A form is: an optional `que`, a subject pronoun, a reflexive pronoun on a
pronominal verb, an auxiliary on a compound tense, and the verb itself. The
verb is cut again into STEM and ENDING, and the stem is flagged when it is
not the stem a learner would build from the infinitive: that flag is what
the page highlights as the irregular part.
"""
import re

COMPOUND = {
    "indicatif/passé-composé", "indicatif/plus-que-parfait",
    "indicatif/futur-antérieur", "conditionnel/passé", "subjonctif/passé",
}

# Candidate endings per person (je, tu, il, nous, vous, ils), longest wins.
ENDINGS = {
    "indicatif/présent": [["s", "x", "e"], ["s", "x", "es"], ["t", "e", "a", ""],
                          ["ons", "mes"], ["ez", "es"], ["ent", "ont"]],
    "indicatif/imparfait": [["ais"], ["ais"], ["ait"], ["ions"], ["iez"], ["aient"]],
    "conditionnel/présent": [["ais"], ["ais"], ["ait"], ["ions"], ["iez"], ["aient"]],
    "indicatif/futur-simple": [["ai"], ["as"], ["a"], ["ons"], ["ez"], ["ont"]],
    "subjonctif/présent": [["e", "s"], ["es", "s"], ["e", "t"], ["ions", "ons"],
                           ["iez", "ez"], ["ent"]],
    "indicatif/passé-simple": [["is", "us", "ins", "ai"], ["is", "us", "ins", "as"],
                               ["it", "ut", "int", "a"], ["îmes", "ûmes", "înmes", "âmes"],
                               ["îtes", "ûtes", "întes", "âtes"],
                               ["irent", "urent", "inrent", "èrent"]],
    "imperatif": [["s", "e", "x"], ["ons"], ["ez", "es"]],
}

_QUE = re.compile(r"^(que |qu')")
_SUBJ = re.compile(r"^(je |j'|tu |il |nous |vous |ils )")
_REFL = re.compile(r"^(me |m'|te |t'|se |s'|nous |vous )")
_AGR = re.compile(r"(\(e\)s|\(es\)|\(e\))$")


def base(inf):
    """The stem a learner reads off the infinitive: prendre -> prend."""
    inf = inf.removeprefix("s'")
    for suf in ("oir", "er", "ir", "re"):
        if inf.endswith(suf):
            return inf[: -len(suf)]
    return inf


def future_stem(inf):
    inf = inf.removeprefix("s'")
    return inf[:-1] if inf.endswith("re") else inf


def regular_pp(inf):
    inf = inf.removeprefix("s'")
    if inf.endswith("er"):
        return inf[:-2] + "é"
    if inf.endswith("oir"):          # before -ir, which it also ends with
        return inf[:-3] + "u"
    if inf.endswith("ir"):
        return inf[:-2] + "i"
    if inf.endswith("re"):
        return inf[:-3] + "u" if inf.endswith("dre") else inf[:-2] + "u"
    return inf


def split_ending(word, candidates):
    best = ""
    for e in candidates:
        if word.endswith(e) and len(word) > len(e) and len(e) >= len(best):
            best = e
    return (word[: len(word) - len(best)] if best else word), best


def parse(form, key, person, inf, refs):
    """One form -> dict of parts. `refs` holds the reference stems a regular
    verb would use, from reference_stems()."""
    p = {"que": "", "pron": "", "refl": "", "aux": "", "stem": "", "end": "",
         "agr": "", "tail": "", "irr": False}
    rest = form
    if key == "imperatif" and "-" in rest:
        rest, tail = rest.split("-", 1)
        p["tail"] = "-" + tail
    m = _QUE.match(rest)
    if m:
        p["que"], rest = m.group(1).strip(), rest[m.end():]
    m = _SUBJ.match(rest)
    if m:
        p["pron"], rest = m.group(1).rstrip(), rest[m.end():]
    if inf.startswith("s'") and key != "imperatif":
        m = _REFL.match(rest)
        if m:
            p["refl"], rest = m.group(1).rstrip(), rest[m.end():]

    if key in COMPOUND:
        p["aux"], word = rest.split(" ", 1)
        m = _AGR.search(word)
        if m:
            p["agr"], word = m.group(1), word[: m.start()]
        elif word.endswith("s") and word[:-1] == refs["pp"]:
            p["agr"], word = "s", word[:-1]
        reg = regular_pp(inf)
        if word == reg:
            p["stem"], p["end"] = word[:-1], word[-1]
        else:
            p["stem"], p["irr"] = word, True
        return p

    stem, end = split_ending(rest, ENDINGS[key][person])
    p["stem"], p["end"] = stem, end
    ref = refs.get((key, person))
    p["irr"] = ref is not None and stem != ref
    return p


def reference_stems(inf, conj):
    """The stem each box would use if the verb were regular."""
    t = conj["tenses"]
    pres = [split_ending(_strip(f, inf), ENDINGS["indicatif/présent"][i])[0]
            for i, f in enumerate(t["indicatif/présent"])]
    b, fut = base(inf), future_stem(inf)
    refs = {"pp": conj["pp"]}
    for i in range(6):
        refs[("indicatif/présent", i)] = b
        refs[("indicatif/imparfait", i)] = pres[3]          # from «nous»
        refs[("indicatif/futur-simple", i)] = fut
        refs[("conditionnel/présent", i)] = fut
        refs[("subjonctif/présent", i)] = pres[3] if i in (3, 4) else pres[5]
    for i in range(3):
        refs[("imperatif", i)] = b
    return refs


def _strip(form, inf):
    rest = _SUBJ.sub("", form, count=1)
    if inf.startswith("s'"):
        rest = _REFL.sub("", rest, count=1)
    return rest
