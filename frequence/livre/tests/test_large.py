"""The large-print edition (build.py --edition large)."""
import json
import os
import tempfile

import pytest

import build
import render
import topdf
import verbes

SRC, _ = verbes.load()
N_VERBS = len(SRC["verbs"]) + 1          # the impersonals share one block
_BOOK = {}


def _large():
    """Build a one-card large-print book with the real verb section once."""
    if not _BOOK:
        d = tempfile.mkdtemp()
        cd = os.path.join(d, "cards"); os.makedirs(cd)
        json.dump({"id": "c", "tier": 1, "order": 1, "title_fr": "Groupe",
                   "title_el": "ομάδα", "accent": "#B5531F",
                   "items": [{"fr": "mot", "el": "λέξη", "key": "on_box"}]},
                  open(os.path.join(cd, "c.json"), "w", encoding="utf-8"),
                  ensure_ascii=False)
        html_path, pdf_path = build.build(cd, os.path.join(d, "out"),
                                          verbs_dir=verbes.DATA, edition="large")
        _BOOK.update(html=open(html_path, encoding="utf-8").read(),
                     pdf=pdf_path,
                     layout=topdf.render(html_path, os.path.join(d, "again.pdf")))
    return _BOOK


def test_large_writes_its_own_files_and_loads_its_stylesheet():
    b = _large()
    assert b["pdf"].endswith("livre-large.pdf")
    assert '<html lang="fr" class="large">' in b["html"]
    assert ".large .wd .el { font-size: 14pt; }" in b["html"]


def test_standard_edition_does_not_load_the_large_stylesheet():
    doc = render.document_html([], "T")
    assert 'class="standard"' in doc and ".large .wd .el" not in doc


def test_unknown_edition_is_refused():
    with pytest.raises(ValueError):
        render.document_html([], "T", edition="huge")


def test_every_verb_has_a_page_of_its_own():
    pages = _large()["layout"]["pages"]
    # the reading guide, one page per verb block, the index
    assert len(pages) == 1 + N_VERBS + 1
    assert all(len(p) == 1 for p in pages)


def test_the_index_spans_two_printed_pages():
    assert _large()["layout"]["physical"][-1] == 2


def test_no_form_or_header_is_cut_off_at_the_large_size():
    assert _large()["layout"]["overflow"] == []
