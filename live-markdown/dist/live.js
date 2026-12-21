import { Facet, Prec, StateEffect, StateField, findClusterBreak } from '@codemirror/state';
import { Decoration, EditorView, RectangleMarker, WidgetType, keymap, layer, repositionTooltips, showTooltip } from '@codemirror/view';
import { ensureSyntaxTree, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { calloutTone, eachReference, openInNewTab, quotes } from './options.js';
import { codeHighlight, markdownSupport } from './language.js';
import { DrawnWidget, codeField } from './drawn.js';
import { htmlKind, inlineImage } from './html.js';
import { ROW_LEAD, TableText, TableWidget, enterTable } from './table.js';
/**
 * Live view: the document is Markdown and stays Markdown, byte for byte, and is
 * drawn rendered. A click moves no text: the marks stay hidden where the cursor
 * is, and only a heading's `#` shows, in the margin. Nothing here edits text
 * except what the person does: typing, a checkbox, a table's cell, a link's
 * address.
 */
/** Tells a live view whether the editor has focus. A view that is switched to
 *  while the editor has focus needs it: a new field starts unfocused, which
 *  would leave the cursor's line rendered. */
export const setLiveFocus = StateEffect.define();
const focusField = StateField.define({
    create: () => false,
    update: (v, tr) => tr.effects.reduce((acc, e) => (e.is(setLiveFocus) ? e.value : acc), v),
});
class TextWidget extends WidgetType {
    text;
    cls;
    constructor(text, cls) {
        super();
        this.text = text;
        this.cls = cls;
    }
    eq(o) { return o.text === this.text && o.cls === this.cls; }
    toDOM() { const s = document.createElement('span'); s.className = this.cls; s.textContent = this.text; return s; }
}
const BULLET = new TextWidget('•', 'cm-lp-bullet');
const OWN_NOTE = Decoration.mark({ class: 'cm-lp-note-raw' });
const OWN_QUOTE = Decoration.mark({ class: 'cm-lp-quote-raw' });
const SPACE = new TextWidget(' ', '');
const RULE = new TextWidget('', 'cm-lp-hrw');
/** Opens or closes the part of a `<details>` that starts at a place. */
const turnFold = StateEffect.define();
class FoldWidget extends WidgetType {
    open;
    constructor(open) {
        super();
        this.open = open;
    }
    eq(w) { return w.open === this.open; }
    toDOM(view) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cm-lp-turn';
        b.tabIndex = -1;
        b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg>';
        this.updateDOM(b);
        b.addEventListener('mousedown', (e) => { e.preventDefault(); if (e.button === 0)
            turn(view, view.posAtDOM(b)); });
        return b;
    }
    updateDOM(b) { b.setAttribute('aria-expanded', String(this.open)); b.title = this.open ? 'Close' : 'Open'; b.setAttribute('aria-label', b.title); return true; }
    ignoreEvent() { return true; }
}
/** Turns a fold. One that closes over the cursor puts the cursor after its name. */
const foldsOf = Facet.define();
function turn(view, at) {
    const f = view.state.facet(foldsOf)[0]?.(view.state).find((x) => x.from === at && x.open), s = view.state.selection.main;
    view.dispatch({ effects: turnFold.of(at), selection: f && s.to > f.name && s.from <= f.to ? { anchor: f.name } : undefined });
}
/** The card around each fold, behind the text. It is one box, whatever is drawn inside: text, a table, a picture. */
const foldCards = layer({
    above: false,
    class: 'cm-lp-cards',
    update: (u) => u.docChanged || u.viewportChanged || u.geometryChanged || u.transactions.some((t) => t.effects.some((e) => e.is(turnFold))),
    markers(view) {
        const folds = view.state.facet(foldsOf)[0]?.(view.state) ?? [], scroll = view.scrollDOM.getBoundingClientRect(), text = view.contentDOM.getBoundingClientRect();
        const left = text.left - scroll.left + view.scrollDOM.scrollLeft * view.scaleX, top = view.documentTop - scroll.top + view.scrollDOM.scrollTop * view.scaleY;
        return folds.filter((f) => f.to >= view.viewport.from && f.from <= view.viewport.to && !folds.some((g) => !g.open && f.from > g.name && f.from < g.to)).map((f) => {
            const a = view.lineBlockAt(f.from), b = view.lineBlockAt(f.to), inset = f.depth * CARD_INSET;
            return new RectangleMarker('cm-lp-card', left / view.scaleX + inset, (top / view.scaleY) + a.top, text.width / view.scaleX - 2 * inset, b.bottom - a.top);
        });
    },
});
/** The space between a card's border and its text, in pixels. The stylesheet has the same number. */
const CARD_INSET = 18;
/** A task's checkbox. A click writes `x` or a space between the brackets. */
class CheckWidget extends WidgetType {
    on;
    locked;
    constructor(on, locked) {
        super();
        this.on = on;
        this.locked = locked;
    }
    eq(o) { return o.on === this.on && o.locked === this.locked; }
    toDOM(view) {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = this.on;
        box.className = 'cm-lp-check';
        box.disabled = this.locked;
        box.addEventListener('mousedown', (e) => {
            e.preventDefault();
            if (this.locked)
                return;
            const at = view.posAtDOM(box) + 1;
            view.dispatch({ changes: { from: at, to: at + 1, insert: this.on ? ' ' : 'x' }, userEvent: 'input.toggle' });
        });
        box.addEventListener('click', (e) => e.preventDefault());
        return box;
    }
    ignoreEvent() { return true; }
}
class ImageWidget extends WidgetType {
    src;
    alt;
    width;
    constructor(src, alt, width = '') {
        super();
        this.src = src;
        this.alt = alt;
        this.width = width;
    }
    eq(o) { return o.src === this.src && o.alt === this.alt && o.width === this.width; }
    toDOM(view) {
        const img = document.createElement('img');
        img.className = 'cm-lp-img';
        img.alt = this.alt;
        img.title = this.alt;
        if (this.width)
            img.setAttribute('width', this.width);
        img.addEventListener('load', () => view.requestMeasure());
        img.src = this.src;
        return img;
    }
    ignoreEvent() { return false; }
}
/** A bare web address: what comes before its site, the site, and the rest. */
const SITE = /^(https?:\/\/)([^/?#\s]+)(.*)$/i;
/** The number of spaces before the marker of the list item a block is in, or -1 outside a list. */
function listLead(state, node) {
    let n = node.parent;
    while (n && n.name !== 'ListItem')
        n = n.parent;
    if (!n)
        return -1;
    const line = state.doc.lineAt(n.from), quote = /^(?:\s*>)*\s?/.exec(line.text)[0];
    return Math.max(0, n.from - line.from - (line.text.trimStart().startsWith('>') ? quote.length : 0));
}
/** The address of a link or image and where it stands, from the node. */
function address(state, node) {
    const url = node.getChild('URL'), marks = node.getChildren('LinkMark');
    return url && marks.length >= 2 ? { from: url.from, to: url.to, href: state.sliceDoc(url.from, url.to), textFrom: marks[0].to, textTo: marks[1].from } : null;
}
function draw(state, focused, o, typed, touched = null, turned = [], done = new Map()) {
    const doc = state.doc;
    const toneOf = o.calloutTone ?? calloutTone;
    const main = state.selection.main;
    const active = new Set();
    if (focused) {
        for (const r of state.selection.ranges) {
            for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++)
                active.add(n);
        }
    }
    const lineActive = (pos) => active.has(doc.lineAt(pos).number);
    const out = [], atoms = [], tables = [], sites = [], own = [], codes = [], folds = [];
    const html = [], notes = [], defs = new Map();
    /** Code is drawn as a picture unless the cursor is in it, which happens only while it is typed or searched. */
    const within = (from, to) => focused && main.to > from && main.from < to;
    const picture = (c) => {
        codes.push(c);
        out.push(Decoration.replace({ widget: new DrawnWidget(doc.sliceString(c.codeFrom, c.codeTo), c.kind, o, done), block: c.kind !== 'formula' }).range(c.from, c.to));
        atoms.push(hidden.range(c.from, c.to));
    };
    let typing = -1;
    // Blank lines of a code block stay lines, and the gap under a heading is smaller.
    const verbatim = new Set(), headings = new Map();
    const hidden = Decoration.replace({});
    const mark = (cls, from, to) => { if (to > from)
        out.push(Decoration.mark({ class: cls }).range(from, to)); };
    const replace = (d, from, to) => { if (to > from) {
        out.push(d.range(from, to));
        atoms.push(hidden.range(from, to));
    } };
    const hide = (from, to) => replace(hidden, from, to);
    const link = (href, from, to) => {
        if (to > from)
            out.push(Decoration.mark({ class: 'cm-lp-link', attributes: { 'data-href': href, title: href } }).range(from, to));
    };
    const lineClass = (lineFrom, cls) => out.push(Decoration.line({ class: cls }).range(lineFrom));
    const eachLine = (from, to, fn) => {
        const first = doc.lineAt(from).number, last = doc.lineAt(to).number;
        for (let n = first; n <= last; n++)
            fn(doc.line(n).from, n, first, last);
    };
    const andSpace = (to) => (doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);
    // Ranges already drawn as a joining space, so a quote marker inside one is not hidden twice.
    const joined = [];
    // A line joined to the one before it is drawn inside that line's element, so what
    // closes a quote goes on the first line of the run.
    const joinedTo = new Map();
    const quoteEnds = new Set();
    const tree = ensureSyntaxTree(state, doc.length, 500);
    if (!tree)
        return { decorations: Decoration.none, atoms: Decoration.none, own: Decoration.none, tables, sites, codes, folds, turned, typing };
    tree.iterate({
        enter: (n) => {
            const name = n.name;
            const heading = /^(ATX|Setext)Heading(\d)$/.exec(name);
            if (heading) {
                eachLine(n.from, n.to, (lf) => lineClass(lf, `cm-lp-h cm-lp-h${Math.min(3, Number(heading[2]))}`));
                if (heading[2] === '1' && n.from > 0)
                    lineClass(doc.lineAt(n.from).from, 'cm-lp-h-in');
                headings.set(doc.lineAt(n.to).number, heading[2]);
                return;
            }
            switch (name) {
                case 'Frontmatter':
                    eachLine(n.from, doc.sliceString(n.to - 1, n.to) === '\n' ? n.to - 1 : n.to, (lf, ln, first, last) => verbatim.add(ln) && lineClass(lf, `cm-lp-pre cm-lp-fm${ln === first ? ' cm-lp-pre-first' : ''}${ln === last ? ' cm-lp-pre-last' : ''}`));
                    return false;
                case 'HeaderMark': {
                    const setext = n.node.parent?.name.startsWith('Setext');
                    if (!lineActive(n.from))
                        hide(n.from, setext ? n.to : andSpace(n.to));
                    // In the margin, so the heading's words stay where they are.
                    else if (!setext && n.from === n.node.parent?.from)
                        mark('cm-lp-hang', n.from, andSpace(n.to));
                    return;
                }
                case 'Blockquote': {
                    const tone = toneOf(doc.sliceString(n.from, Math.min(n.to, n.from + 160)));
                    eachLine(n.from, n.to, (lf, ln, first) => lineClass(lf, [
                        'cm-lp-bq', tone ? `cm-lp-bq--${tone}` : '', ln === first ? 'cm-lp-bq-first' : '',
                    ].filter(Boolean).join(' ')));
                    quoteEnds.add(doc.lineAt(n.to).number);
                    return;
                }
                case 'QuoteMark':
                    if (!joined.some(([a, b]) => n.from >= a && n.from < b))
                        hide(n.from, andSpace(n.to));
                    return;
                case 'FootnoteReference': {
                    const name = doc.sliceString(n.from + 2, n.to - 1);
                    notes.push({ from: n.from, to: n.to, name });
                    return false;
                }
                case 'FootnoteDefinition': {
                    const m = n.node.getChild('FootnoteMark'), name = /^\[\^([^\]]+)/.exec(doc.sliceString(m.from, m.to))[1];
                    if (!defs.has(name))
                        defs.set(name, { from: m.from, to: m.to, text: doc.sliceString(m.to, n.to) });
                    return;
                }
                case 'HTMLBlock':
                    {
                        const text = doc.sliceString(n.from, n.to), to = n.from + text.trimEnd().length;
                        html.push({ from: n.from, to: n.to, text });
                        const kind = n.node.parent?.name === 'Document' && doc.lineAt(n.from).from === n.from && doc.lineAt(to).to === to && !within(n.from, to) && htmlKind(text);
                        if (!kind || (kind === 'empty' && !state.readOnly))
                            return false;
                        // A tag that only wraps what follows has nothing to show. To a reader it is not there; a writer sees it.
                        if (kind === 'empty')
                            replace(Decoration.replace({ block: true }), n.from, to);
                        else
                            picture({ from: n.from, to, codeFrom: n.from, codeTo: to, kind: 'html' });
                        eachLine(n.from, to, (_lf, ln) => verbatim.add(ln));
                        return false;
                    }
                case 'HTMLTag': {
                    const i = inlineImage(doc.sliceString(n.from, n.to)), src = i?.src && o.resolveImage?.(i.src);
                    if (src && doc.lineAt(n.from).number === doc.lineAt(n.to).number)
                        replace(Decoration.replace({ widget: new ImageWidget(src, i.alt, i.width) }), n.from, n.to);
                    return false;
                }
                case 'InlineMath':
                    if (!o.renderFormula)
                        return false;
                    if (within(n.from, n.to) || doc.lineAt(n.from).number !== doc.lineAt(n.to).number)
                        mark('cm-lp-code', n.from, n.to);
                    else
                        picture({ from: n.from, to: n.to, codeFrom: n.from + 1, codeTo: n.to - 1, kind: 'formula' });
                    return false;
                case 'DisplayMath': {
                    // On lines of its own it stands in the middle, else in the sentence.
                    if (!o.renderFormula)
                        return false;
                    const whole = doc.lineAt(n.from).from === n.from && doc.lineAt(n.to).to === n.to;
                    if (within(n.from, n.to) || (!whole && doc.lineAt(n.from).number !== doc.lineAt(n.to).number))
                        mark('cm-lp-code', n.from, n.to);
                    else
                        picture({ from: n.from, to: n.to, codeFrom: n.from + 2, codeTo: n.to - 2, kind: whole ? 'block' : 'formula' });
                    return false;
                }
                case 'Paragraph':
                case 'Task': {
                    const only = n.node.firstChild;
                    if (only?.name === 'DisplayMath' && only.from === n.from && only.to === n.to && o.renderFormula)
                        return;
                    // Hard-wrapped lines draw as one paragraph; the file keeps its wraps. A line
                    // break typed here is drawn as a break: the person has just made it.
                    const first = doc.lineAt(n.from).number, last = doc.lineAt(n.to).number;
                    const lead = listLead(state, n.node);
                    spoken(n.node);
                    if (name === 'Paragraph' && n.node.parent?.name === 'ListItem')
                        entry(n.node);
                    const start = doc.line(first), before = start.text.slice(0, n.from - start.from);
                    if (lead >= 0 && !/[^\s>]/.test(before))
                        indent(start.from, n.from, lead);
                    for (let l = first; l < last; l++) {
                        const line = doc.line(l), next = doc.line(l + 1);
                        const skip = ROW_LEAD.exec(next.text)[0].length;
                        const alert = l === first && /^((?:\s*>)+\s*)\[!(\w+)\]\s*$/.exec(line.text);
                        if (alert) {
                            replace(Decoration.replace({ widget: new TextWidget(alert[2][0].toUpperCase() + alert[2].slice(1).toLowerCase(), 'cm-lp-alert') }), line.from + alert[1].length, line.to);
                            continue;
                        }
                        // A hard break of the document, or one just typed.
                        if (/(\\| {2})$/.test(line.text) || typed.includes(line.to)) {
                            if (lead >= 0)
                                indent(next.from, next.from + skip, lead);
                            continue;
                        }
                        joined.push([line.to, next.from + skip]);
                        joinedTo.set(l + 1, joinedTo.get(l) ?? l);
                        replace(Decoration.replace({ widget: SPACE }), line.to, next.from + skip);
                    }
                    return;
                }
                case 'TaskMarker':
                    replace(Decoration.replace({ widget: new CheckWidget(/x/i.test(doc.sliceString(n.from, n.to)), state.readOnly) }), n.from, n.to);
                    return;
                case 'StrongEmphasis':
                    mark('cm-lp-strong', n.from, n.to);
                    return;
                case 'Emphasis':
                    mark('cm-lp-em', n.from, n.to);
                    return;
                case 'Strikethrough':
                    mark('cm-lp-del', n.from, n.to);
                    return;
                case 'InlineCode':
                    mark('cm-lp-code', n.from, n.to);
                    return;
                case 'EmphasisMark':
                case 'StrikethroughMark':
                    hide(n.from, n.to);
                    return;
                case 'CodeMark':
                    if (n.node.parent?.name === 'InlineCode')
                        hide(n.from, n.to);
                    return;
                case 'Image': {
                    const url = n.node.getChild('URL');
                    const src = url && o.resolveImage?.(doc.sliceString(url.from, url.to));
                    if (!src || doc.lineAt(n.from).number !== doc.lineAt(n.to).number)
                        return false;
                    const alt = /^!\[([^\]]*)\]/.exec(doc.sliceString(n.from, n.to))?.[1] ?? '';
                    replace(Decoration.replace({ widget: new ImageWidget(src, alt) }), n.from, n.to);
                    return false;
                }
                case 'Link': {
                    const a = address(state, n.node);
                    if (!a)
                        return;
                    link(a.href, n.from, n.to);
                    // The address shows only while it is selected, as it is right after ⌘K.
                    const typing = focused && main.from > a.textTo && main.to < n.to;
                    if (!typing && doc.lineAt(a.textTo).number === doc.lineAt(n.to).number) {
                        hide(n.from, a.textFrom);
                        hide(a.textTo, n.to);
                    }
                    return;
                }
                case 'URL':
                    if (n.node.parent?.name !== 'Link') {
                        const href = doc.sliceString(n.from, n.to), site = n.node.parent?.name !== 'LinkReference' && SITE.exec(href);
                        link(href, n.from, n.to);
                        if (!site)
                            return;
                        // A dot typed after it can still be part of it, so it shows whole up to the next space.
                        const word = n.to + /^\S*/.exec(doc.sliceString(n.to, doc.lineAt(n.to).to))[0].length;
                        if (focused && touched && touched[0] <= word && touched[1] >= n.from && main.from >= n.from && main.to <= word) {
                            typing = n.from;
                            return;
                        }
                        const from = n.from + site[1].length, to = from + site[2].length;
                        hide(n.from, from);
                        mark('cm-lp-site', from, to);
                        hide(to, n.to);
                        sites.push({ from: n.from, to: n.to });
                    }
                    return;
                case 'ListMark': {
                    const t = doc.sliceString(n.from, n.to);
                    const bullet = /^[-*+]$/.test(t), task = n.node.parent?.getChild('Task');
                    const line = doc.lineAt(n.from), space = listLead(state, n.node);
                    if (bullet && task)
                        hide(n.from, andSpace(n.to));
                    else if (bullet)
                        replace(Decoration.replace({ widget: BULLET }), n.from, n.to);
                    if (space)
                        out.push(Decoration.mark({ class: 'cm-lp-lead' }).range(n.from - space, n.from));
                    // Air above an item, less above a nested one, and none where a blank line gives it.
                    const above = line.number > 1 ? doc.line(line.number - 1).text : '';
                    if (/[^\s>]/.test(above))
                        lineClass(line.from, n.node.parent?.parent?.parent?.name === 'ListItem' ? 'cm-lp-li-in' : 'cm-lp-li-gap');
                    out.push(Decoration.line({ class: 'cm-lp-li', attributes: { style: `--lm-lead: ${space}` } }).range(line.from));
                    return;
                }
                case 'HorizontalRule':
                    if (!lineActive(n.from))
                        replace(Decoration.replace({ widget: RULE }), n.from, n.to);
                    return;
                case 'Table': {
                    // A block widget covers whole lines, with the spaces or quote marks before them.
                    const from = doc.lineAt(n.from).from, to = doc.lineAt(n.to).to;
                    if (!/^(?:\s*>)*\s*$/.test(doc.sliceString(from, n.from))) {
                        eachLine(n.from, n.to, (lf) => lineClass(lf, 'cm-lp-tsrc'));
                        return false;
                    }
                    let quote = n.node.parent;
                    while (quote && quote.name !== 'Blockquote')
                        quote = quote.parent;
                    const tone = quote && toneOf(doc.sliceString(quote.from, Math.min(quote.to, quote.from + 160)));
                    const second = doc.line(doc.lineAt(from).number + 1);
                    if (focused && main.empty && main.head >= second.from && main.head <= second.to) {
                        eachLine(n.from, n.to, (lf) => lineClass(lf, 'cm-lp-tsrc'));
                        tables.push({ from, to, raw: true });
                        return false;
                    }
                    const src = doc.sliceString(from, to), here = main.from >= from && main.to <= to;
                    const widget = new TableWidget(src, quote ? `cm-lp-bq${tone ? ` cm-lp-bq--${tone}` : ''}` : '', listLead(state, n.node), state.readOnly, here ? Math.max(0, doc.lineAt(main.head).number - doc.lineAt(from).number - 1) : -1, o.openLink ?? openInNewTab);
                    tables.push({ from, to, raw: false });
                    out.push(Decoration.replace({ widget, block: true }).range(from, to));
                    atoms.push(hidden.range(from, to));
                    return false;
                }
                case 'CodeBlock': {
                    // An indented block: its four spaces are hidden on every line, so the code starts at the box's edge.
                    const col = n.from - doc.lineAt(n.from).from;
                    eachLine(n.from, n.to, (lf, ln, first, last) => {
                        if (col >= 4 && doc.sliceString(lf + col - 4, lf + col) === '    ')
                            hide(lf + col - 4, lf + col);
                        return lineClass(lf, `cm-lp-pre${ln === first ? ' cm-lp-pre-first' : ''}${ln === last ? ' cm-lp-pre-last' : ''}`) && verbatim.add(ln);
                    });
                    return false;
                }
                case 'FencedCode': {
                    const info = n.node.getChild('CodeInfo'), marks = n.node.getChildren('CodeMark');
                    if (o.renderDiagram && info && marks.length > 1 && doc.sliceString(info.from, info.to) === 'mermaid' && doc.lineAt(n.from).from === n.from && !within(n.from, n.to)) {
                        const codeFrom = doc.lineAt(n.from).to + 1, codeTo = doc.lineAt(marks[1].from).from - 1;
                        if (codeTo > codeFrom && doc.sliceString(codeFrom, codeTo).trim()) {
                            picture({ from: n.from, to: n.to, codeFrom, codeTo, kind: 'diagram' });
                            eachLine(n.from, n.to, (_lf, ln) => verbatim.add(ln));
                            return false;
                        }
                    }
                    // The language and the backticks show only while the cursor is in the block. Their place stays, so nothing moves.
                    const inside = focused && main.from <= n.to && main.to >= n.from;
                    eachLine(n.from, n.to, (lf, ln, first, last) => lineClass(lf, [
                        'cm-lp-pre', ln === first ? `cm-lp-pre-first cm-lp-pre-name${inside ? ' cm-lp-pre-on' : ''}` : '', ln === last ? 'cm-lp-pre-last' : '',
                    ].filter(Boolean).join(' ')) && verbatim.add(ln));
                    // The backticks stand in the margin.
                    for (const m of n.node.getChildren('CodeMark'))
                        mark(inside ? 'cm-lp-fence cm-lp-fence-on' : 'cm-lp-fence', m.from, m.to);
                    return false;
                }
            }
        },
    });
    /** Quoted words in a paragraph. Marks inside code, an address or an HTML tag are not quotation marks. */
    function spoken(p) {
        let text = doc.sliceString(p.from, p.to);
        if (!/["“„«]/.test(text))
            return;
        p.cursor().iterate((c) => {
            if (!/^(InlineCode|URL|LinkTitle|HTMLTag|InlineMath|DisplayMath)$/.test(c.name))
                return;
            text = text.slice(0, c.from - p.from) + ' '.repeat(c.to - c.from) + text.slice(c.to - p.from);
            return false;
        });
        for (const [a, b] of quotes(text)) {
            mark('cm-lp-quote', p.from + a, p.from + b);
            // The stylesheet draws a better mark in place of the file's own. Not with a widget: a line can break beside one.
            for (const [at, side] of [[a, 'open'], [b - 1, 'close']]) {
                mark(`cm-lp-quote-${side}`, p.from + at, p.from + at + 1);
                own.push(OWN_QUOTE.range(p.from + at, p.from + at + 1));
            }
        }
    }
    /** A list item that reads as an entry: a date or a short link before a colon is a label, and a last sentence in italics is its source. */
    function entry(p) {
        const text = doc.sliceString(p.from, p.to), label = (from, to, colon) => {
            mark('cm-lp-label', from, to);
            mark('cm-lp-label-end', colon, colon + 1);
        };
        const first = p.firstChild, item = doc.lineAt(p.parent.from).number === doc.lineAt(p.from).number;
        if (item) {
            const l = first?.from === p.from ? (first.name === 'Link' ? first : first.name === 'StrongEmphasis' ? first.getChild('Link') : null) : null;
            const a = l && address(state, l), after = first && /^ ?[:–—]/.exec(doc.sliceString(first.to, first.to + 2));
            const plain = /^([^:\n*_`[\]<]{1,28}):\s/.exec(text);
            if (a && after && !/^[*_]*[^\n]{33}|\n/.test(doc.sliceString(a.textFrom, a.textTo)))
                label(a.textFrom, a.textTo, first.to + after[0].length - 1);
            else if (plain && /\d/.test(plain[1]))
                label(p.from, p.from + plain[1].length, p.from + plain[1].length);
        }
        const last = p.lastChild;
        if (last?.name === 'Emphasis' && last.to === p.to && /[.!?…"”')]\s+$/.test(doc.sliceString(p.from, last.from)))
            mark('cm-lp-source', last.from, last.to);
    }
    /** A line of a list item that has no marker: its text stands under the item's text. */
    function indent(lineFrom, textFrom, lead) {
        const spaces = textFrom - (/\s*$/.exec(doc.sliceString(lineFrom, textFrom))[0].length);
        const quoted = doc.sliceString(lineFrom, spaces).trimEnd().endsWith('>') ? Math.min(spaces + 1, textFrom) : spaces;
        hide(quoted, textFrom);
        out.push(Decoration.line({ class: 'cm-lp-cont', attributes: { style: `--lm-lead: ${lead}` } }).range(lineFrom));
    }
    for (let n = 1; n <= doc.lines; n++) {
        const line = doc.line(n), level = headings.get(n - 1);
        if (!/[^\s>]/.test(line.text) && !verbatim.has(n))
            lineClass(line.from, `cm-lp-gap${level ? (level === '1' ? ' cm-lp-gap-title' : ' cm-lp-gap-heading') : ''}`);
    }
    for (const n of quoteEnds)
        lineClass(doc.line(joinedTo.get(n) ?? n).from, 'cm-lp-bq-last');
    eachReference(doc.toString(), o.references, (from, to, href) => out.push(Decoration.mark({ class: 'cm-lp-ref', attributes: href ? { 'data-href': href, title: href } : undefined }).range(from, to)));
    // A footnote's number is its place in the text, whatever its name in the file. Without its note it stays as it is written.
    const numbers = new Map();
    for (const r of notes) {
        const d = defs.get(r.name);
        if (!d)
            continue;
        if (!numbers.has(r.name)) {
            const n = numbers.size + 1;
            numbers.set(r.name, n);
            out.push(Decoration.mark({ class: 'cm-lp-note-n', attributes: { 'data-n': String(n), 'data-to': String(r.from), 'data-note': `note-${n}`, title: 'Back to the text' } }).range(d.from, d.to));
            own.push(OWN_NOTE.range(d.from, d.to));
            atoms.push(hidden.range(d.from, d.to));
            lineClass(d.from, 'cm-lp-note-line');
        }
        const n = numbers.get(r.name);
        out.push(Decoration.mark({ class: 'cm-lp-note', attributes: { 'data-n': String(n), 'data-to': String(d.to), 'data-note': `note-${n}`, title: d.text } }).range(r.from, r.to));
        own.push(OWN_NOTE.range(r.from, r.to));
        atoms.push(hidden.range(r.from, r.to));
    }
    // `<details>`: its first lines are one line with a button and the name, and its last one is not shown.
    const depths = new Map();
    const begun = [];
    for (const h of html) {
        const b = /^<details(\s[^>]*)?>\s*<summary>\s*(?=\S)([^\n]*?)\s*<\/summary>\s*$/i.exec(h.text);
        if (b && doc.lineAt(h.from).from === h.from) {
            const at = h.from + h.text.indexOf(b[2], h.text.toLowerCase().indexOf('<summary>') + 9);
            begun.push({ from: h.from, name: [at, at + b[2].length], to: h.to, open: (/\bopen\b/i.test(b[1] ?? '') || !!o.unfold) !== turned.includes(h.from) });
        }
        else if (/^<\/details>\s*$/i.test(h.text) && begun.length) {
            const b = begun.pop(), end = h.from + h.text.trimEnd().length;
            folds.push({ from: b.from, name: b.name[1], to: end, open: b.open, depth: begun.length });
            replace(Decoration.replace({ widget: new FoldWidget(b.open) }), b.from, b.name[0]);
            mark('cm-lp-fold-name', b.name[0], b.name[1]);
            lineClass(b.from, `cm-lp-fold${b.open ? ' cm-lp-fold-open' : ''}`);
            if (!b.open)
                continue;
            hide(b.name[1], b.to);
            eachLine(b.to, h.from, (lf, ln, first, last) => { if (ln > first && ln < last)
                depths.set(lf, (depths.get(lf) ?? 0) + 1); });
            hide(h.from, end);
            lineClass(h.from, 'cm-lp-fold-end');
        }
    }
    for (const [lf, d] of depths)
        lineClass(lf, `cm-lp-fold-body cm-lp-in-${Math.min(d, 4)}`);
    const shut = folds.filter((f) => !f.open), inShut = (from) => shut.some((f) => from >= f.name && from <= f.to && from > f.from);
    if (shut.length) {
        const keep = (a) => { const k = a.filter((x) => !inShut(x.from)); a.length = 0; a.push(...k); };
        keep(out);
        keep(own);
        keep(atoms);
        keep(tables);
        keep(sites);
        keep(codes);
        for (const f of shut)
            if (!shut.some((g) => g !== f && f.from > g.name && f.from < g.to))
                hide(f.name, f.to);
    }
    // Nothing is drawn inside a table but the table.
    const free = (r) => r.value.spec.block || !tables.some((t) => !t.raw && r.from >= t.from && r.from <= t.to);
    return { decorations: Decoration.set(tables.length ? out.filter(free) : out, true), atoms: Decoration.set(atoms, true), own: Decoration.set(own, true), tables, sites, codes, folds, turned, typing };
}
/** What the live view draws for a state. `typed` holds the line breaks to draw as breaks. */
export function buildLiveDecorations(state, focused, o = {}, typed = []) {
    return draw(state, focused, o, typed).decorations;
}
/** What a change typed or deleted, when it can be part of a bare address. A letter taken out counts where it was. */
function touchedBy(tr, before) {
    let at = before.typing < 0 ? null : [tr.changes.mapPos(before.typing, -1), tr.changes.mapPos(before.typing, -1)];
    if (!tr.isUserEvent('input.type') && !tr.isUserEvent('delete'))
        return at;
    tr.changes.iterChanges((fromA, toA, fromB, toB, text) => {
        const typed = text.toString();
        if (typed ? !/\s/.test(typed) : before.sites.some((s) => fromA < s.to && toA > s.from))
            at = [fromB, toB];
    });
    return at;
}
/** Backspace and Delete at the edge of an address drawn as its site take one letter of the address, which then shows whole. */
const deleteInSite = (dir, sitesOf) => ({ state, dispatch }) => {
    const r = state.selection.main;
    if (state.readOnly || !r.empty || state.selection.ranges.length > 1)
        return false;
    const s = sitesOf(state).find((x) => {
        const m = SITE.exec(state.sliceDoc(x.from, x.to)), start = x.from + m[1].length, end = start + m[2].length;
        return dir < 0 ? (r.head === start || (r.head >= end && r.head === x.to)) : r.head === x.from || (r.head === end && end < x.to);
    });
    if (!s)
        return false;
    const from = dir < 0 ? r.head - 1 : r.head;
    dispatch(state.update({ changes: { from, to: from + 1 }, selection: { anchor: from }, userEvent: 'delete', scrollIntoView: true }));
    return true;
};
/** The line breaks typed since the view opened. They stay drawn as breaks, so the text does not close up behind the cursor. */
const typedBreaks = StateField.define({
    create: () => [],
    update(v, tr) {
        if (!tr.docChanged)
            return v;
        const kept = v.map((p) => tr.changes.mapPos(p, 1)).filter((p) => tr.newDoc.sliceString(p, p + 1) === '\n');
        if (tr.isUserEvent('input')) {
            tr.changes.iterChanges((_a, _b, from, _to, text) => {
                const t = text.toString();
                for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1))
                    kept.push(from + i);
            });
        }
        return [...new Set(kept)];
    },
});
const INLINE_MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'CodeMark', 'LinkMark', 'URL', 'LinkTitle']);
/** The hidden inline range that ends (or starts) at a place: `**`, a backtick, `[` or `](address)`. */
function hiddenAt(state, pos, side) {
    const n = syntaxTree(state).resolveInner(pos, side);
    if (!INLINE_MARKS.has(n.name) || (side < 0 ? n.to : n.from) !== pos)
        return null;
    const p = n.parent;
    if (p?.name === 'Link') {
        const a = address(state, p);
        if (!a)
            return null;
        if (side < 0 ? pos === p.to : pos === a.textTo)
            return { from: a.textTo, to: p.to };
        return { from: p.from, to: a.textFrom };
    }
    if (n.name === 'CodeMark' && p?.name !== 'InlineCode' || n.name === 'URL')
        return null;
    return { from: n.from, to: n.to };
}
/** Backspace and Delete beside hidden marks take the letter that is seen there, never a mark alone. */
const deleteSeen = (dir) => ({ state, dispatch }) => {
    const r = state.selection.main;
    if (state.readOnly || !r.empty || state.selection.ranges.length > 1 || !hiddenAt(state, r.head, dir))
        return false;
    let pos = r.head;
    for (let m; (m = hiddenAt(state, pos, dir));)
        pos = dir < 0 ? m.from : m.to;
    const line = state.doc.lineAt(pos);
    if (pos === (dir < 0 ? line.from : line.to)) {
        dispatch(state.update({ selection: { anchor: pos } }));
        return false;
    }
    const next = line.from + findClusterBreak(line.text, pos - line.from, dir > 0);
    let from = Math.min(pos, next), to = Math.max(pos, next);
    // The last letter goes with the marks around it.
    for (let a, b; (a = hiddenAt(state, from, -1)) && (b = hiddenAt(state, to, 1));) {
        from = a.from;
        to = b.to;
    }
    dispatch(state.update({ changes: { from, to }, selection: { anchor: from }, userEvent: 'delete', scrollIntoView: true }));
    return true;
};
/** The link or image whose words the cursor is in. */
function linkAt(state) {
    const { head, empty } = state.selection.main;
    if (!empty || state.readOnly)
        return null;
    for (const side of [-1, 1]) {
        for (let n = syntaxTree(state).resolveInner(head, side); n; n = n.parent) {
            if (n.name === 'URL' && !/^(Link|Image|LinkReference)$/.test(n.parent?.name ?? '')) {
                const href = state.sliceDoc(n.from, n.to);
                if (SITE.test(href))
                    return { at: n.from, from: n.from, to: n.to, href, textFrom: n.from, textTo: n.to, bare: true };
            }
            if (n.name !== 'Link' && n.name !== 'Image')
                continue;
            const a = address(state, n);
            if (a && (n.name === 'Image' ? head >= n.from && head <= n.to : head >= a.textFrom && head <= a.textTo))
                return { at: n.from, ...a, bare: false };
        }
    }
    return null;
}
/** The address of the link under the cursor, in a small field above it. It opens by a click or a key, never by itself. */
function linkField(open) {
    const tooltip = (pos) => ({
        pos, above: true,
        create(view) {
            const dom = document.createElement('div'), input = document.createElement('input'), go = document.createElement('button');
            dom.className = 'cm-lp-address';
            input.value = linkAt(view.state)?.href ?? '';
            input.spellcheck = false;
            input.setAttribute('aria-label', 'Address');
            go.type = 'button';
            go.title = 'Open';
            go.setAttribute('aria-label', 'Open');
            go.textContent = '↗';
            input.addEventListener('input', () => {
                const l = linkAt(view.state), href = input.value.trim().replace(/[\s()<>]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29');
                // A bare address is written only while it still reads as one.
                if (l && href && (!l.bare || /^https?:\/\/[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/i.test(href) && /[\w/=&#%+-]$/.test(href)))
                    view.dispatch({ changes: { from: l.from, to: l.to, insert: href }, userEvent: 'input.address' });
            });
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                view.focus();
            } });
            go.addEventListener('mousedown', (e) => { e.preventDefault(); const l = linkAt(view.state); if (l)
                open(l.href); });
            dom.append(input, go);
            // Over the line the cursor is on, where the link's words start on it. The link's own start can be drawn at the end of the line above.
            const getCoords = (at) => {
                const l = linkAt(view.state), head = view.state.selection.main, here = l && view.coordsAtPos(head.head, head.assoc || 1);
                if (!l || !here)
                    return view.coordsAtPos(at, 1) ?? { left: 0, right: 0, top: 0, bottom: 0 };
                const start = Math.max(l.textFrom, view.moveToLineBoundary(head, false).head), words = view.coordsAtPos(start, 1);
                return words && Math.abs(words.top - here.top) < (here.bottom - here.top) / 2 ? { ...words, top: here.top, bottom: here.bottom } : here;
            };
            return { dom, getCoords, update(u) { if (u.selectionSet)
                    repositionTooltips(view); const l = linkAt(view.state); if (l && document.activeElement !== input && input.value !== l.href)
                    input.value = l.href; } };
        },
    });
    return StateField.define({
        create: () => null,
        update(v, tr) {
            if (!tr.docChanged && !tr.selection)
                return v;
            const l = linkAt(tr.state);
            if (!l || (!v && !tr.isUserEvent('select')))
                return null;
            return v && tr.changes.mapPos(v.pos) === l.at ? (v.pos === l.at ? v : { ...v, pos: l.at }) : tooltip(l.at);
        },
        provide: (f) => showTooltip.from(f),
    });
}
/** ⌘-click (Ctrl-click) on a link opens it; a plain click only places the cursor.
 *  In a read-only view a plain click opens it. */
const openLinks = (open) => EditorView.domEventHandlers({
    mousedown(e, view) {
        const a = e.target.closest('[data-href]');
        if (!a || e.button !== 0 || !(e.metaKey || e.ctrlKey || view.state.readOnly))
            return false;
        open(a.dataset.href);
        e.preventDefault();
        return true;
    },
});
export function livePreview(o = {}) {
    const open = o.openLink ?? openInNewTab;
    const done = new Map();
    /** The folds that are turned after a change. */
    const turnedBy = (d, tr) => {
        let t = tr.docChanged ? d.turned.map((p) => tr.changes.mapPos(p, 1)) : d.turned;
        for (const e of tr.effects)
            if (e.is(turnFold))
                t = t.includes(e.value) ? t.filter((p) => p !== e.value) : [...t, e.value];
        return t;
    };
    const drawn = StateField.define({
        create: (s) => draw(s, s.field(focusField, false) ?? false, o, s.field(typedBreaks, false) ?? [], null, [], done),
        update(d, tr) {
            if (!(tr.docChanged || tr.selection || tr.reconfigured || tr.startState.readOnly !== tr.state.readOnly || tr.effects.some((e) => e.is(setLiveFocus) || e.is(turnFold))))
                return d;
            const again = (t) => draw(tr.state, tr.state.field(focusField), o, tr.state.field(typedBreaks), touchedBy(tr, d), t, done);
            const now = again(turnedBy(d, tr)), { main } = tr.state.selection;
            // One with an end of the selection inside, such as a search result, opens.
            const around = tr.selection || tr.docChanged ? now.folds.filter((f) => !f.open && [main.anchor, main.head].some((p) => p > f.name && p < f.to)) : [];
            return around.length ? again([...now.turned.filter((p) => !around.some((f) => f.from === p)), ...around.filter((f) => !now.turned.includes(f.from)).map((f) => f.from)]) : now;
        },
        provide: (f) => [EditorView.decorations.from(f, (d) => d.decorations), Prec.highest(EditorView.decorations.from(f, (d) => d.own)), EditorView.atomicRanges.of((v) => v.state.field(f).atoms)],
    });
    const tableOf = (state, from, to) => state.field(drawn).tables.find((t) => !t.raw && from >= t.from && to <= t.to);
    /** An arrow key that would pass a table goes into it. */
    const step = (dir) => (view) => {
        const r = view.state.selection.main;
        if (!r.empty || view.state.readOnly)
            return false;
        const next = view.moveVertically(r, dir > 0).head, lo = Math.min(r.head, next), hi = Math.max(r.head, next);
        const found = view.state.field(drawn).tables.filter((t) => !t.raw && (dir > 0 ? t.from > r.head && t.from <= hi : t.to < r.head && t.to >= lo));
        const t = dir > 0 ? found[0] : found[found.length - 1];
        if (!t)
            return false;
        enterTable(view, t.from, dir > 0 ? t.from : view.state.doc.lineAt(t.to).from);
        return true;
    };
    /** Enter after the line under a header that has no rows yet: the first row. */
    const firstRow = (view) => {
        const { state } = view, head = state.selection.main.head, t = state.field(drawn).tables.find((x) => x.raw && x.to === head);
        if (!t || state.readOnly)
            return false;
        const [add] = new TableText(state.sliceDoc(t.from, t.to)).addRow(0);
        view.dispatch({ changes: { from: t.to, insert: add.insert }, selection: { anchor: t.to + add.insert.indexOf('|') + 2 }, userEvent: 'input.table' });
        return true;
    };
    const sitesOf = (s) => s.field(drawn).sites;
    return [
        markdownSupport(o),
        syntaxHighlighting(codeHighlight),
        focusField,
        typedBreaks,
        drawn,
        linkField(open),
        codeField((s) => s.field(drawn).codes),
        foldsOf.of((s) => s.field(drawn).folds),
        foldCards,
        EditorView.domEventHandlers({
            mousedown(e, view) {
                const n = e.target.closest('[data-note]');
                if (!n || e.button !== 0)
                    return false;
                e.preventDefault();
                const to = Number(n.dataset.to);
                view.dispatch({ selection: { anchor: to }, effects: EditorView.scrollIntoView(to, { y: 'center' }) });
                return true;
            },
        }),
        EditorView.focusChangeEffect.of((_s, focusing) => setLiveFocus.of(focusing)),
        openLinks(open),
        Prec.highest(keymap.of([
            { key: 'Backspace', run: deleteInSite(-1, sitesOf) }, { key: 'Delete', run: deleteInSite(1, sitesOf) },
            { key: 'Backspace', run: deleteSeen(-1) }, { key: 'Delete', run: deleteSeen(1) },
            { key: 'Enter', run: firstRow }, { key: 'ArrowDown', run: step(1) }, { key: 'ArrowUp', run: step(-1) },
        ])),
        // A cursor that lands in a table (a search result, an outline, a table just typed) goes into its cell.
        EditorView.updateListener.of((u) => {
            if (!(u.selectionSet || u.docChanged || u.focusChanged) || !u.view.hasFocus || u.state.readOnly)
                return;
            const r = u.state.selection.main, t = tableOf(u.state, r.from, r.to);
            if (t && !(r.empty && (r.head === t.from || r.head === t.to) && !u.docChanged && !u.transactions.some((x) => x.selection && !x.isUserEvent('select')))) {
                setTimeout(() => { if (u.view.dom.isConnected && u.view.hasFocus && u.view.state.selection.main.eq(r))
                    enterTable(u.view, t.from, r.head); });
            }
        }),
    ];
}
