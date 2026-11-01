#!/usr/bin/env python3
"""data/verbes/verbes.json -> data/verbes/conjugaisons.json.

Run by hand (`make verbes`) after changing the verb list, never by the build:
the build reads the generated JSON and needs nothing installed. This script
needs `verbecc` (pip install verbecc), the LGPL conjugator built on Verbiste's
tables. The output is plain data and is committed.

verbecc is good, not perfect: it returns no present for `falloir` and puts
`apparaître` on avoir. So the impersonal verbs are hand-written in
verbes.json, and tests/test_verbes.py holds an independent list of forms
every table must agree with.
"""
import json
import logging
import os
import sys
import warnings

logging.disable(logging.CRITICAL)
warnings.filterwarnings("ignore")

from verbecc import CompleteConjugator, LangCodeISO639_1 as Lang  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, "data", "verbes", "verbes.json")
OUT = os.path.join(HERE, "data", "verbes", "conjugaisons.json")

# The eleven tenses that get a table, as (mood, tense) in verbecc's names.
# The literary ones — passé antérieur, imperfect and pluperfect subjunctive —
# are left out on purpose; the passé simple stays because books use it.
TENSES = [
    ("indicatif", "présent"), ("indicatif", "imparfait"),
    ("indicatif", "futur-simple"), ("conditionnel", "présent"),
    ("indicatif", "passé-composé"), ("indicatif", "plus-que-parfait"),
    ("indicatif", "futur-antérieur"), ("conditionnel", "passé"),
    ("subjonctif", "présent"), ("subjonctif", "passé"),
    ("indicatif", "passé-simple"),
]
PERSONS = [("1", "s"), ("2", "s"), ("3", "s"), ("1", "p"), ("2", "p"), ("3", "p")]
SUBJECTS = {"je", "tu", "il", "nous", "vous", "ils"}


def merge_gender(m, f):
    """'je suis allé' + 'je suis allée' -> 'je suis allé(e)'."""
    head, mw = m.rsplit(" ", 1)
    fw = f.rsplit(" ", 1)[1]
    if fw == mw:
        return m
    if fw == mw + "e":
        return f"{head} {mw}(e)"
    if fw == mw + "es":
        return f"{head} {mw}(es)"
    if mw.endswith("s") and fw == mw[:-1] + "es":
        return f"{head} {mw[:-1]}(e)s"
    return f"{m} / {fw}"


def tense_rows(rows, persons=PERSONS):
    out = []
    for p, n in persons:
        hits = [r for r in rows if r.get("p") == p and r.get("n") == n
                and (r.get("pr") in SUBJECTS or r.get("pr") is None)]
        if p == "3":
            hits = [r for r in hits if r.get("pr") in ("il", "ils")]
        if not hits:
            raise SystemExit(f"no form for person {p}{n}")
        by_g = {r.get("g"): r["c"][0] for r in hits}
        if "m" in by_g and "f" in by_g:
            out.append(merge_gender(by_g["m"], by_g["f"]))
        else:
            out.append(hits[0]["c"][0])
    return out


def conjugate(cc, inf):
    j = json.loads(cc.conjugate(inf).to_json())
    m = j["moods"]
    tenses = {f"{mood}/{t}": tense_rows(m[mood][t]) for mood, t in TENSES}
    # A verb with no imperative (pouvoir) gets an empty list, printed as a dash.
    imp_rows = m["imperatif"]["imperatif-présent"]
    imp = (tense_rows(imp_rows, [("2", "s"), ("1", "p"), ("2", "p")])
           if imp_rows else [])
    pp = {(r.get("g"), r.get("n")): r["c"][0]
          for r in m["participe"]["participe-passé"]}
    pc = tenses["indicatif/passé-composé"][0]
    aux = "être" if (" suis " in pc or pc.startswith("je me ")
                     or pc.startswith("je m'")) else "avoir"
    # A pronominal verb comes back as pp «étant assis», ppr «asseyant»: keep
    # the participle itself, and give the present one its «s'».
    ppr = m["participe"]["participe-présent"][0]["c"][0]
    if inf.startswith("s'"):
        ppr = "s'" + ppr
    return {
        "template": j["verb"]["template"],
        "aux": aux,
        "pp": (pp.get(("m", "s")) or next(iter(pp.values()))).split()[-1],
        "ppr": ppr,
        "tenses": tenses,
        "imperatif": imp,
    }


def main():
    src = json.load(open(SRC, encoding="utf-8"))
    cc = CompleteConjugator(Lang.fr)
    out, problems = {}, []
    for v in src["verbs"]:
        head = conjugate(cc, v["fr"])
        out[v["fr"]] = head
        for like in v.get("like", []):
            other = conjugate(cc, like["fr"])
            if (other["template"], other["aux"]) != (head["template"], head["aux"]):
                problems.append(
                    f"{like['fr']} is {other['template']}/{other['aux']}, "
                    f"but its head {v['fr']} is {head['template']}/{head['aux']}")
    if problems:
        raise SystemExit("a `like` verb does not conjugate as its head:\n  "
                         + "\n  ".join(problems))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1, sort_keys=True)
        f.write("\n")
    print(f"{len(out)} verbs -> {os.path.relpath(OUT, HERE)}")


if __name__ == "__main__":
    sys.exit(main())
