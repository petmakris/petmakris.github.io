#!/usr/bin/env python3
"""The irregular-verb section at the back of the book.

Content lives in data/verbes/: verbes.json is the hand-kept list (order,
Greek, which verbs ride along under a head), conjugaisons.json the tables
generated from it by scripts/gen-verbes.py.

Layout rule, asked for by the reader: a verb is never split, and a page holds
only the verbs that fit WHOLE. The space left over goes between the verbs as
room for notes, never at the bottom of the page. CSS cannot share leftover
space out like that across a page flow, so the pages are packed in the
browser at print time: PAGINATE_JS measures every block at the printed width
and groups them into fixed-height pages. topdf calls it before printing; a
reader on a phone never sees pages and gets the blocks one after another.
"""
import html as _html
import json
import os

import conjparts

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data", "verbes")

ACCENT = "#4B5A8C"

# The twelve boxes of every verb, in reading order on a 4 x 3 grid. Row one is
# the simple tenses; row two their compound tenses, each directly under the
# simple tense that lends it its auxiliary (passé composé under présent:
# j'ai -> j'ai pris). Row three is what is left.
CELLS = [
    ("indicatif/présent",          "Présent",              "ενεστώτας"),
    ("indicatif/imparfait",        "Imparfait",            "παρατατικός"),
    ("indicatif/futur-simple",     "Futur simple",         "μέλλοντας"),
    ("conditionnel/présent",       "Conditionnel présent", "υποθετική"),
    ("indicatif/passé-composé",    "Passé composé",        "αόριστος (σύνθ.)"),
    ("indicatif/plus-que-parfait", "Plus-que-parfait",     "υπερσυντέλικος"),
    ("indicatif/futur-antérieur",  "Futur antérieur",      "συντελ. μέλλοντας"),
    ("conditionnel/passé",         "Conditionnel passé",   "υποθ. παρελθ."),
    ("subjonctif/présent",         "Subjonctif présent",   "υποτακτική"),
    ("subjonctif/passé",           "Subjonctif passé",     "υποτ. παρελθ."),
    ("indicatif/passé-simple",     "Passé simple",         "αόριστος (γραπτός)"),
    ("imperatif",                  "Impératif",            "προστακτική"),
]

# What each box is FOR, for the legend on the section's first page.
USES = {
    "indicatif/présent":          "τώρα, συνήθειες — je prends",
    "indicatif/imparfait":        "διαρκές ή επαναλαμβανόμενο στο παρελθόν, περιγραφή — je prenais",
    "indicatif/futur-simple":     "θα πάρω — je prendrai",
    "conditionnel/présent":       "θα ήθελα, ευγένεια — je voudrais",
    "indicatif/passé-composé":    "τελειωμένη πράξη· ο συνηθισμένος χρόνος του παρελθόντος στον προφορικό λόγο — j'ai pris",
    "indicatif/plus-que-parfait": "είχα πάρει — j'avais pris",
    "indicatif/futur-antérieur":  "θα έχω πάρει — j'aurai pris",
    "conditionnel/passé":         "θα είχα πάρει — j'aurais pris",
    "subjonctif/présent":         "να…, μετά από il faut que, je veux que — que je prenne",
    "subjonctif/passé":           "να έχω πάρει — que j'aie pris",
    "indicatif/passé-simple":     "μόνο σε βιβλία και παραμύθια· αρκεί να το αναγνωρίζεις — il prit",
    "imperatif":                  "εντολή — prends ! prenons ! prenez !",
}

# The longest form, in characters, that fits a tense box at 10pt. Set for the
# 166mm text width (style.css @page); a longer form shrinks to fit.
FIT_CHARS = 23

MOOD = {"indicatif": "ind", "conditionnel": "cond", "subjonctif": "subj",
        "imperatif": "imp", "participes": "imp"}


def load(data_dir=DATA):
    src = json.load(open(os.path.join(data_dir, "verbes.json"), encoding="utf-8"))
    conj = json.load(open(os.path.join(data_dir, "conjugaisons.json"),
                          encoding="utf-8"))
    return src, conj


def _e(s):
    return _html.escape(s)


def _rows_html(parts, key, aux):
    """One tense's forms as a grid: a column per part that ANY row has, so
    que, pronoun, auxiliary and verb line up down the table. The verb is
    stem + ending, the stem marked when it is irregular (conjparts)."""
    cols = [k for k in ("que", "pron", "refl", "aux") if any(p[k] for p in parts)]
    plural_at = 1 if key == "imperatif" else 3
    out = []
    for i, p in enumerate(parts):
        pl = " pl" if i == plural_at else ""
        for k in cols:
            if k == "aux" and p[k]:
                out.append(f'<span class="vc aux {aux}{pl}"><i>{_e(p[k])}</i></span>')
            else:
                # j' / qu' sit against the verb: the column stays, the gap goes.
                el = " elid" if p[k].endswith("'") else ""
                out.append(f'<span class="vc {k}{pl}{el}">{_e(p[k])}</span>')
        st = f'<span class="st{" irr" if p["irr"] else ""}">{_e(p["stem"])}</span>'
        en = f'<span class="en">{_e(p["end"])}</span>' if p["end"] else ""
        ag = f'<span class="ag">{_e(p["agr"])}</span>' if p["agr"] else ""
        tl = f'<span class="tl">{_e(p["tail"])}</span>' if p["tail"] else ""
        out.append(f'<span class="vc v{pl}">{st}{en}{ag}{tl}</span>')
    if not parts:
        out.append('<span class="vc v none">δεν υπάρχει</span>')
        cols = []
    tmpl = " ".join(["auto"] * len(cols) + ["1fr"])
    # A box holds about 27 characters at 10pt. The longest forms
    # («que nous nous soyons assis(es)») shrink their own box, not the book.
    longest = max((sum(len(p[k]) + 1 for k in ("que", "pron", "refl", "aux"))
                   + len(p["stem"] + p["end"] + p["agr"] + p["tail"])
                   for p in parts), default=0)
    fs = f";font-size:{max(7.6, 10 * FIT_CHARS / longest):.1f}pt" \
        if longest > FIT_CHARS else ""
    return (f'<div class="rows" style="grid-template-columns:{tmpl}{fs}">'
            f'{"".join(out)}</div>')


def _tense(key, fr, el, body):
    mood = MOOD[key.split("/")[0]]
    lit = " lit" if key == "indicatif/passé-simple" else ""
    return (f'<div class="tc m-{mood}{lit}"><div class="th">'
            f'<span class="nm">{_e(fr)}</span><span class="gr">{_e(el)}</span></div>'
            f'{body}</div>')


def _aux_class(aux):
    return "etre" if aux == "être" else "avoir"


def verb_html(n, verb, conj):
    c = conj[verb["fr"]]
    refs = conjparts.reference_stems(verb["fr"], c)
    aux = _aux_class(c["aux"])
    cells = []
    for key, fr, el in CELLS:
        rows = c["imperatif"] if key == "imperatif" else c["tenses"][key]
        parts = [conjparts.parse(f, key, i, verb["fr"], refs)
                 for i, f in enumerate(rows)]
        cells.append(_tense(key, fr, el, _rows_html(parts, key, aux)))

    like = ""
    if verb.get("like"):
        like = ('<div class="vlike"><span class="lab" lang="el">ίδια κλίση</span>'
                + "".join(f'<span class="lk"><b>{_e(x["fr"])}</b> '
                          f'<span class="el">{_e(x["el"])}</span></span>'
                          for x in verb["like"]) + "</div>")
    note = f'<div class="vnote">{_e(verb["note"])}</div>' if verb.get("note") else ""

    return (
        f'<div class="vblock verb" id="v-{n}">'
        f'<div class="vhead"><span class="vnum">{n}</span>'
        f'<h3>{_e(verb["fr"])}</h3><span class="el">{_e(verb["el"])}</span>'
        f'<span class="meta"><span class="pill {aux}">+ {_e(c["aux"])}</span>'
        f'<span class="pill">p. passé <b>{_e(c["pp"])}</b></span>'
        f'<span class="pill">p. présent <b>{_e(c["ppr"])}</b></span></span></div>'
        f'{like}{note}<div class="vgrid">{"".join(cells)}</div></div>'
    )


def impersonal_html(n, imp):
    """falloir and pleuvoir share one block: each box has their two rows."""
    names = [v["fr"] for v in imp["verbs"]]
    cells = []
    for key, fr, el in CELLS:
        if key == "imperatif":
            rows = "".join(f'<span class="vc v">{_e(f)}</span>'
                           for f in imp["tenses"]["participes"])
            body = f'<div class="rows" style="grid-template-columns:1fr">{rows}</div>'
            cells.append(_tense("participes", "Participes", "μετοχές", body))
            continue
        parts = []
        for inf, f in zip(names, imp["tenses"][key]):
            pp = imp["tenses"]["participes"][names.index(inf)].split()[-1]
            parts.append(conjparts.parse(f, key, 2, inf, {"pp": pp}))
        cells.append(_tense(key, fr, el, _rows_html(parts, "impersonnel", "avoir")))
    heads = "".join(f'<h3>{_e(v["fr"])}</h3><span class="el">{_e(v["el"])}</span>'
                    for v in imp["verbs"])
    return (
        f'<div class="vblock verb imp" id="v-{n}">'
        f'<div class="vhead"><span class="vnum">{n}</span>{heads}'
        f'<span class="meta"><span class="pill avoir">+ avoir</span>'
        f'<span class="pill">μόνο με <b>il</b></span></span></div>'
        f'<div class="vgrid">{"".join(cells)}</div></div>'
    )


def opener_html(n_verbs):
    legend = "".join(
        _tense(key, fr, el, f'<p class="use">{_e(USES[key])}</p>')
        for key, fr, el in CELLS)
    key = (
        '<div class="vkey">'
        '<div class="moods"><span><span class="sw ind"></span>indicatif</span>'
        '<span><span class="sw cond"></span>conditionnel</span>'
        '<span><span class="sw subj"></span>subjonctif</span>'
        '<span><span class="sw imp"></span>impératif</span></div>'
        '<div class="chips">'
        '<span class="vc v m-ind"><span class="st">pren</span><span class="en">ons</span></span>'
        '<span>η κατάληξη, στο χρώμα της έγκλισης</span>'
        '<span class="vc v m-ind"><span class="st irr">ir</span><span class="en">ai</span></span>'
        '<span>ανώμαλο θέμα: όχι αυτό που βγαίνει από το απαρέμφατο</span>'
        '<span class="vc aux etre"><i>suis</i></span><span>βοηθητικό être</span>'
        '<span class="vc aux avoir"><i>ai</i></span><span>βοηθητικό avoir</span>'
        '</div></div>')
    return (
        '<div class="vblock vopen">'
        '<div class="vhead"><h3>Les verbes irréguliers</h3>'
        '<span class="el">τα ανώμαλα ρήματα</span></div>'
        '<div class="vintro">'
        f'<p>Τα {n_verbs} πιο συχνά ανώμαλα ρήματα, με σειρά συχνότητας: '
        f'το 1 είναι το πιο συχνό. Τα δύο απρόσωπα (falloir, pleuvoir) είναι στο τέλος, στο {n_verbs - 1}. '
        'Ακολουθεί ένα ευρετήριο με αλφαβητική σειρά.</p>'
        '<p>Κάθε ρήμα έχει 12 κουτιά, πάντα στην ίδια θέση. Η πρώτη σειρά έχει '
        'τους απλούς χρόνους. Η δεύτερη έχει τους σύνθετους, ο καθένας κάτω από '
        'τον χρόνο που του δίνει το βοηθητικό: <b>j\'ai</b> → <b>j\'ai pris</b>. '
        'Η τρίτη σειρά έχει όσα έμειναν: την υποτακτική (απλή και σύνθετη), '
        'τον γραπτό αόριστο και την προστακτική.</p>'
        '<p><b>(e)</b>: με βοηθητικό <b>être</b> η μετοχή συμφωνεί με το '
        'υποκείμενο — <b>je suis allé</b> (άντρας), <b>je suis allée</b> (γυναίκα).</p>'
        '<p><b>ίδια κλίση</b>: ρήματα που κλίνονται ακριβώς όπως το κύριο ρήμα.</p>'
        '<p><b>p. passé</b> = participe passé (μετοχή παρακειμένου: <b>j\'ai été</b>), '
        '<b>p. présent</b> = participe présent (-ant: <b>en étant</b>).</p>'
        '</div>'
        f'{key}<div class="vgrid legend">{legend}</div></div>'
    )


def index_html(src):
    entries = []
    for n, v in enumerate(src["verbs"], 1):
        entries.append((v["fr"], v["el"], n, True))
        for x in v.get("like", []):
            entries.append((x["fr"], x["el"], n, False))
    n_imp = len(src["verbs"]) + 1
    for v in src["impersonnels"]["verbs"]:
        entries.append((v["fr"], v["el"], n_imp, True))
    key = lambda e: e[0].removeprefix("s'").replace("é", "e").replace("ê", "e") \
        .replace("î", "i").replace("â", "a")
    rows = "".join(
        f'<li data-v="{n}"{" class=head" if head else ""}><b>{_e(fr)}</b> '
        f'<span class="el">{_e(el)}</span><span class="n">{n}</span></li>'
        for fr, el, n, head in sorted(entries, key=key))
    return (
        '<div class="vblock vindex">'
        '<div class="vhead"><h3>Index des verbes</h3>'
        '<span class="el">ευρετήριο — ο αριθμός είναι το ρήμα· με έντονο μπλε το κύριο ρήμα</span></div>'
        f'<ul>{rows}</ul></div>'
    )


def section_html(data_dir=DATA):
    src, conj = load(data_dir)
    blocks = [opener_html(len(src["verbs"]) + len(src["impersonnels"]["verbs"]))]
    blocks += [verb_html(n, v, conj) for n, v in enumerate(src["verbs"], 1)]
    blocks.append(impersonal_html(len(src["verbs"]) + 1, src["impersonnels"]))
    blocks.append(index_html(src))
    return (f'<section class="verbs" style="--accent:{ACCENT}">'
            f'{"".join(blocks)}</section><script>{PAGINATE_JS}</script>')


# Run by topdf after print media is on and the viewport is the printed width.
# Greedy: a page takes blocks while the next one still fits whole. A page with
# room left over puts it BETWEEN its blocks as ruled note space; only a page
# holding a single block has nowhere to put it but after.
PAGINATE_JS = r"""
window.paginateVerbs = function () {
  const sec = document.querySelector('.verbs');
  if (!sec || sec.classList.contains('paged')) return [];
  const px = mm => { const d = document.createElement('div');
    d.style.height = mm + 'mm'; document.body.appendChild(d);
    const h = d.getBoundingClientRect().height; d.remove(); return h; };
  const H = px(270), GAP = px(6);
  // The large-print edition gives every block its own page.
  const ONE = document.documentElement.classList.contains('large');
  const blocks = [...sec.querySelectorAll(':scope > .vblock')];
  const pages = []; let cur = [], used = 0;
  for (const b of blocks) {
    const h = b.getBoundingClientRect().height;
    const need = h + (cur.length ? GAP : 0);
    if (cur.length && (ONE || used + need > H)) { pages.push(cur); cur = []; used = 0; }
    used += cur.length ? h + GAP : h; cur.push(b);
  }
  if (cur.length) pages.push(cur);
  const report = [], physical = [];
  for (const pg of pages) {
    const p = document.createElement('div'); p.className = 'vpage';
    // A block taller than a page (the large index) flows over as many
    // printed pages as it needs instead of being cut at the page height.
    const tall = pg.length === 1 && pg[0].getBoundingClientRect().height > H;
    if (tall) p.classList.add('free');
    physical.push(tall ? Math.ceil(pg[0].getBoundingClientRect().height / H) : 1);
    pg.forEach((b, i) => {
      if (i) { const n = document.createElement('div'); n.className = 'notes'; p.appendChild(n); }
      p.appendChild(b);
    });
    if (pg.length === 1 && !tall) { const n = document.createElement('div'); n.className = 'notes'; p.appendChild(n); }
    sec.appendChild(p);
    report.push(pg.map(b => b.getBoundingClientRect().height));
  }
  sec.classList.add('paged');
  // Once the book's page numbers are known (topdf's second pass), the index
  // points at the printed page, not at the verb's number.
  if (typeof window.VERB_START === 'number') {
    const at = {};
    let pn = window.VERB_START;
    pages.forEach((pg, i) => { pg.forEach(b => { if (b.id) at[b.id] = pn; }); pn += physical[i]; });
    sec.querySelectorAll('.vindex li').forEach(li => {
      const n = li.querySelector('.n'), pn = at['v-' + li.dataset.v];
      if (n && pn) n.textContent = pn;
    });
    const sub = sec.querySelector('.vindex .vhead .el');
    if (sub) sub.textContent = 'ευρετήριο — ο αριθμός είναι η σελίδα· με έντονο μπλε το κύριο ρήμα';
  }
  // A form wider than its tense box, or a tense header wider than its box, is
  // cut off by the box's rounded border.
  const overflow = [...sec.querySelectorAll('.tc')]
    .filter(t => t.scrollWidth > t.clientWidth + 1 ||
                 t.querySelector('.th').scrollWidth > t.querySelector('.th').clientWidth + 1)
    .map(t => t.closest('.vblock').id + ' ' + t.querySelector('.nm').textContent);
  return {page: H, gap: GAP, pages: report, physical, overflow};
};
"""
