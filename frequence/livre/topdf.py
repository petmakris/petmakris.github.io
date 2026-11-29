#!/usr/bin/env python3
"""HTML -> A4 PDF via headless Chromium.

Chromium is the reference renderer because the HTML is also the artefact you
open in a browser, so the print must match what the browser shows. WeasyPrint
was evaluated and is degraded: it lacks color-mix(), so every tint vanishes.
"""
import asyncio
import os
import re
import sys


async def _render(html_path, pdf_path, verb_start=None):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        # The viewport is the printed width (A4 less the 22mm side margins), so
        # anything measured before printing is measured as it will print.
        await page.set_viewport_size({"width": A4_CONTENT_PX, "height": 1100})
        await page.goto(f"file://{os.path.abspath(html_path)}")
        await page.emulate_media(media="print")
        await page.evaluate("document.fonts.ready")
        if verb_start is not None:
            await page.evaluate(f"window.VERB_START = {int(verb_start)}")
        layout = await page.evaluate(
            "window.paginateVerbs ? window.paginateVerbs() : null")
        await page.pdf(path=pdf_path, format="A4",
                       print_background=True, prefer_css_page_size=True)
        await browser.close()
        return layout


# 166mm (210mm A4 less 2 x 22mm side margins, see @page in style.css) at
# CSS's 96 px per inch.
A4_CONTENT_PX = round(166 / 25.4 * 96)


def render(html_path, pdf_path):
    """Render one HTML file to A4 PDF. Overwrites pdf_path.

    Returns the verb section's page packing (see verbes.PAGINATE_JS), or None
    for a document without one."""
    layout = asyncio.run(_render(html_path, pdf_path))
    if layout and layout.get("pages"):
        # Second pass: the verb section is the last thing in the book, so its
        # first page is the total less its own printed pages (a block taller
        # than a page, like the large index, counts every page it fills). The index then prints
        # real page numbers; they cannot change the page count.
        own = sum(layout.get("physical") or [1] * len(layout["pages"]))
        start = page_count(pdf_path) - own + 1
        layout = asyncio.run(_render(html_path, pdf_path, verb_start=start))
    return layout


def page_count(pdf_path):
    """Number of pages in a PDF, by counting page objects."""
    data = open(pdf_path, "rb").read()
    return len(re.findall(rb"/Type\s*/Page[^s]", data))


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        out = arg.replace(".html", ".pdf")
        render(arg, out)
        print(f"{out}  {os.path.getsize(out)//1024} KB  {page_count(out)} pages")
