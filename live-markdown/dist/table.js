import { WidgetType, runScopeHandlers } from '@codemirror/view';
/** What stands before a row: the marks of a quote and the spaces of a list item. */
export const ROW_LEAD = /^(?:\s*>)*\s*/;
/** Where the cells of a line are, with their spaces. A pipe belongs to a cell only when it is written `\|`. */
export function splitRow(line) {
    const start = ROW_LEAD.exec(line)[0].length, end = line.trimEnd().length;
    const open = line[start] === '|';
    const cells = [];
    let from = open ? start + 1 : start, close = false;
    for (let i = from; i < end; i++) {
        if (line[i] === '\\') {
            i++;
            continue;
        }
        if (line[i] === '|') {
            cells.push({ from, to: i });
            from = i + 1;
            close = from === end;
        }
    }
    if (!close)
        cells.push({ from, to: Math.max(from, end) });
    return { start, open, close, cells };
}
const trimmed = (line, s) => {
    const t = line.slice(s.from, s.to), lead = t.length - t.trimStart().length;
    return t.trim() ? { from: s.from + lead, to: s.from + t.trimEnd().length } : { from: s.from + Math.min(1, t.length), to: s.from + Math.min(1, t.length) };
};
const escapePipes = (text) => text.replace(/\\?\|/g, '\\|');
/** The text of each cell of a line, with `\|` read as a pipe. */
export function tableCells(line) {
    return splitRow(line).cells.map((s) => line.slice(s.from, s.to).trim().replace(/\\\|/g, '|'));
}
/** A table's text with the edits a person makes to it. Row 0 is the header; every edit is a change of the text. */
export class TableText {
    src;
    lines;
    starts = [];
    columns;
    constructor(src) {
        this.src = src;
        this.lines = src.split('\n');
        let at = 0;
        for (const l of this.lines) {
            this.starts.push(at);
            at += l.length + 1;
        }
        this.columns = splitRow(this.lines[0]).cells.length;
    }
    get rows() { return this.lines.length - 1; }
    lineOf(row) { return row === 0 ? 0 : row + 1; }
    text(row, col) { return tableCells(this.lines[this.lineOf(row)] ?? '')[col] ?? ''; }
    align(col) {
        const c = tableCells(this.lines[1])[col] ?? '';
        return /^:-*:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '';
    }
    /** The row, the column and the place in the cell's text of a place in the table's text. */
    at(pos) {
        let n = this.lines.length - 1;
        while (n > 0 && this.starts[n] > pos)
            n--;
        if (n === 1)
            return { row: this.rows > 1 ? 1 : 0, col: 0, offset: 0 };
        const line = this.lines[n], ch = pos - this.starts[n], cells = splitRow(line).cells.slice(0, this.columns);
        let col = cells.findIndex((c) => ch <= c.to);
        if (col < 0)
            col = cells.length - 1;
        return { row: n ? n - 1 : 0, col, offset: Math.max(0, ch - trimmed(line, cells[col]).from) };
    }
    write(row, col, text) {
        const n = this.lineOf(row), line = this.lines[n], r = splitRow(line), clean = escapePipes(text.replace(/\s*\n\s*/g, ' ').trim());
        if (col < r.cells.length) {
            const s = trimmed(line, r.cells[col]);
            return [{ from: this.starts[n] + s.from, to: this.starts[n] + s.to, insert: clean }];
        }
        // A short row: the cells before this one are written empty.
        const end = this.starts[n] + line.trimEnd().length;
        return [{ from: end, insert: (r.close ? '' : ' |') + '  |'.repeat(col - r.cells.length) + ` ${clean} |` }];
    }
    addRow(after) {
        const n = after === 0 ? 1 : this.lineOf(after);
        const lead = ROW_LEAD.exec(this.lines[n])[0];
        return [{ from: this.starts[n] + this.lines[n].length, insert: `\n${lead}|${'  |'.repeat(this.columns)}` }];
    }
    removeRow(row) {
        if (row === 0)
            return [];
        const n = this.lineOf(row);
        return [{ from: this.starts[n] - 1, to: this.starts[n] + this.lines[n].length }];
    }
    addColumn(after) {
        return this.lines.flatMap((line, n) => {
            const r = splitRow(line), c = r.cells[after];
            if (!c)
                return [];
            const last = after === r.cells.length - 1 && !r.close;
            return [{ from: this.starts[n] + c.to, insert: (n === 1 ? '|---' : '|  ') + (last ? '|' : '') }];
        });
    }
    removeColumn(col) {
        if (this.columns < 2)
            return [];
        return this.lines.flatMap((line, n) => {
            const r = splitRow(line), c = r.cells[col], at = this.starts[n];
            if (!c)
                return [];
            const cut = r.open || col > 0 ? { from: at + c.from - 1, to: at + c.to } : { from: at + c.from, to: at + Math.min(line.length, c.to + 1) };
            // One column is a table only with a pipe at its end.
            const end = at + line.trimEnd().length;
            return this.columns === 2 && !r.close ? [cut, { from: end, insert: ' |' }] : [cut];
        });
    }
}
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|(?<![*\w])[*_]([^*_\s](?:[^*_]*[^*_\s])?)[*_](?![*\w])|~~(.+?)~~|\[([^\]]+)\]\(([^)]+)\)|<br\s*\/?>|(https?:\/\/[^\s<]*[^\s<.,:;!?)"'*_~])|(?<![\p{L}\p{N}"=])"(?=\S)([^"]{0,600}?[^\s"])"(?![\p{L}\p{N}"])|(?:“([^“”]+)”|«([^«»]+)»)/gu;
/** The inline marks inside a cell, built as DOM nodes, so no cell text is ever parsed as HTML. */
function appendInline(parent, md) {
    let last = 0;
    const put = (tag, text, nested = true) => {
        const el = document.createElement(tag);
        if (nested)
            appendInline(el, text);
        else
            el.textContent = text;
        parent.append(el);
        return el;
    };
    for (const m of md.matchAll(INLINE)) {
        if (m.index > last)
            parent.append(md.slice(last, m.index));
        if (m[1] !== undefined)
            put('code', m[1], false);
        else if (m[2] !== undefined)
            put('strong', m[2]);
        else if (m[3] !== undefined)
            put('em', m[3]);
        else if (m[4] !== undefined)
            put('s', m[4]);
        else if (m[5] !== undefined) {
            const a = put('span', m[5]);
            a.className = 'cm-lp-link';
            a.dataset.href = m[6];
            a.title = m[6];
        }
        else if (m[7] !== undefined) {
            const a = put('span', m[7].split(/[/?#]/)[2], false);
            a.className = 'cm-lp-link cm-lp-site';
            a.dataset.href = a.title = m[7];
        }
        else if (m[8] ?? m[9] ?? m[10]) {
            const q = put('span', (m[8] ?? m[9] ?? m[10]));
            q.className = 'cm-lp-quote';
            for (const [side, place] of [['open', 'prepend'], ['close', 'append']]) {
                const s = document.createElement('span');
                s.className = `cm-lp-quote-${side}`;
                q[place](s);
            }
        }
        else
            parent.append(document.createElement('br'));
        last = m.index + m[0].length;
    }
    if (last < md.length)
        parent.append(md.slice(last));
}
/** The place in the Markdown of a place in the drawn text: both are walked, and marks that are not drawn are passed. */
export function rawOffset(raw, drawn, offset) {
    let r = 0;
    for (let d = 0; d < offset && r < raw.length; d++) {
        while (r < raw.length && raw[r] !== drawn[d])
            r++;
        r++;
    }
    return Math.min(r, raw.length);
}
const ICONS = {
    addRow: ['Add a row below', 'M2.5 3.5h11v4h-11zM8 10v4M6 12h4'],
    addColumn: ['Add a column to the right', 'M3.5 2.5h4v11h-4zM10 8h4M12 6v4'],
    removeRow: ['Delete this row', 'M2.5 3.5h11v4h-11zM6 12h4'],
    removeColumn: ['Delete this column', 'M3.5 2.5h4v11h-4zM10 8h4'],
};
const lives = new WeakMap();
export class TableWidget extends WidgetType {
    src;
    cls;
    lead;
    locked;
    on;
    open;
    table;
    constructor(src, cls, lead, locked, on, open) {
        super();
        this.src = src;
        this.cls = cls;
        this.lead = lead;
        this.locked = locked;
        this.on = on;
        this.open = open;
        this.table = new TableText(src);
    }
    eq(o) { return o.src === this.src && o.cls === this.cls && o.lead === this.lead && o.locked === this.locked && o.on === this.on; }
    get estimatedHeight() { return this.table.rows * 42 + 18; }
    ignoreEvent() { return true; }
    toDOM(view) {
        const outer = document.createElement('div');
        lives.set(outer, { w: this, view, cell: null });
        this.draw(outer);
        listen(outer, view);
        return outer;
    }
    updateDOM(outer) {
        const live = lives.get(outer);
        if (!live)
            return false;
        const old = live.w;
        live.w = this;
        if (old.table.rows !== this.table.rows || old.table.columns !== this.table.columns || old.locked !== this.locked) {
            // The cells are new elements, so the cursor is put back: without it the next key, such as another undo, goes nowhere.
            const was = live.cell, at = was && document.activeElement instanceof HTMLElement ? caret(document.activeElement) : 0;
            this.draw(outer);
            if (was)
                queueMicrotask(() => { if (outer.isConnected && !outer.contains(document.activeElement))
                    enter(outer, Math.min(was[0], live.w.table.rows - 1), Math.min(was[1], live.w.table.columns - 1), at); });
            return true;
        }
        this.dress(outer);
        for (const c of outer.querySelectorAll('[data-row]')) {
            const row = Number(c.dataset.row), col = Number(c.dataset.col), raw = this.table.text(row, col);
            c.style.textAlign = this.table.align(col);
            if (c === document.activeElement) {
                // The cell being typed in is left alone, unless its text came from elsewhere (an undo).
                if (c.textContent.trim() !== raw) {
                    const at = caret(c);
                    c.textContent = raw;
                    place(c, Math.min(at, raw.length));
                }
            }
            else if (old.table.text(row, col) !== raw)
                drawCell(c, raw);
        }
        return true;
    }
    destroy(outer) {
        const live = lives.get(outer);
        if (!live?.cell)
            return;
        // An undo took the whole table away while a cell had the cursor.
        queueMicrotask(() => { if (document.activeElement === document.body && live.view.dom.isConnected && !live.view.state.doc.toString().includes(live.w.src))
            live.view.focus(); });
    }
    dress(outer) {
        outer.className = `cm-lp-table${this.cls ? ` ${this.cls}` : ''}`;
        outer.style.setProperty('--lm-lead', String(this.lead));
        outer.classList.toggle('cm-lp-table-in', this.lead >= 0);
        outer.querySelectorAll('tr').forEach((tr, i) => tr.classList.toggle('cm-lp-row-on', i === this.on));
    }
    draw(outer) {
        const t = this.table, table = document.createElement('table');
        const head = table.createTHead(), body = table.createTBody();
        for (let row = 0; row < t.rows; row++) {
            const tr = (row ? body : head).insertRow();
            for (let col = 0; col < t.columns; col++) {
                const c = document.createElement(row ? 'td' : 'th');
                c.dataset.row = String(row);
                c.dataset.col = String(col);
                c.style.textAlign = t.align(col);
                if (!this.locked)
                    c.contentEditable = 'plaintext-only';
                drawCell(c, t.text(row, col));
                tr.append(c);
            }
        }
        const wrap = document.createElement('div');
        wrap.className = 'cm-lp-tablewrap';
        wrap.append(table);
        const tools = document.createElement('div');
        tools.className = 'cm-lp-tools';
        if (!this.locked)
            for (const [name, [title, path]] of Object.entries(ICONS)) {
                const b = document.createElement('button');
                b.type = 'button';
                b.title = title;
                b.tabIndex = -1;
                b.dataset.do = name;
                b.setAttribute('aria-label', title);
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                svg.setAttribute('viewBox', '0 0 16 16');
                p.setAttribute('d', path);
                svg.append(p);
                b.append(svg);
                tools.append(b);
            }
        outer.replaceChildren(tools, wrap);
        this.dress(outer);
    }
}
function drawCell(c, raw) { c.replaceChildren(); appendInline(c, raw); }
function caret(c) {
    const s = document.getSelection();
    if (!s?.rangeCount || !c.contains(s.focusNode))
        return 0;
    const r = document.createRange();
    r.setStart(c, 0);
    r.setEnd(s.focusNode, s.focusOffset);
    return r.toString().length;
}
function place(c, from, to = from) {
    const t = c.firstChild, n = t?.textContent?.length ?? 0;
    if (t)
        document.getSelection()?.setBaseAndExtent(t, Math.min(from, n), t, Math.min(to, n));
    else
        document.getSelection()?.collapse(c, 0);
}
const cellOf = (outer, row, col) => outer.querySelector(`[data-row="${row}"][data-col="${col}"]`);
/** Puts the cursor in a cell. The cell then shows its Markdown, and the columns keep their widths while it is edited. */
function enter(outer, row, col, from = Infinity, to = from) {
    const live = lives.get(outer), c = cellOf(outer, row, col);
    if (!c || live.w.locked)
        return;
    const table = outer.querySelector('table');
    if (!table.style.tableLayout) {
        const widths = [...table.rows[0].cells].map((x) => x.getBoundingClientRect().width);
        [...table.rows[0].cells].forEach((x, i) => { x.style.width = `${widths[i]}px`; });
        table.style.tableLayout = 'fixed';
    }
    if (document.activeElement !== c) {
        c.textContent = live.w.table.text(row, col);
        c.focus({ preventScroll: true });
    }
    live.cell = [row, col];
    place(c, from, to);
    c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** Puts the cursor in the cell at a place in the document, once the table there is drawn. */
export function enterTable(view, from, pos, tries = 20) {
    const outer = [...view.contentDOM.querySelectorAll('.cm-lp-table')].find((d) => lives.has(d) && view.posAtDOM(d) === from);
    if (outer) {
        const p = lives.get(outer).w.table.at(pos - from);
        enter(outer, p.row, p.col, p.offset);
    }
    else if (tries)
        requestAnimationFrame(() => { if (view.dom.isConnected && view.hasFocus)
            enterTable(view, from, pos, tries - 1); });
}
function listen(outer, view) {
    const live = lives.get(outer);
    const cell = (e) => e.target.closest('[data-row]');
    const change = (specs, kind) => {
        const base = view.posAtDOM(outer);
        const move = (s) => ({ ...s, from: s.from + base, ...(s.to === undefined ? {} : { to: s.to + base }) });
        if (specs.length)
            view.dispatch({ changes: specs.map(move), userEvent: kind });
    };
    const leave = (after) => {
        const base = view.posAtDOM(outer), end = base + live.w.src.length, doc = view.state.doc;
        if (after && end === doc.length)
            view.dispatch({ changes: { from: end, insert: '\n\n' }, userEvent: 'input' });
        const at = after ? Math.min(end + 1, view.state.doc.length) : Math.max(0, base - 1);
        view.focus();
        view.dispatch({ selection: { anchor: at }, scrollIntoView: true, userEvent: 'select' });
    };
    const run = (name) => {
        if (!live.cell)
            return;
        const [row, col] = live.cell, t = live.w.table;
        let next;
        if (name === 'addRow') {
            change(t.addRow(row), 'input.table');
            next = [row + 1, col];
        }
        else if (name === 'addColumn') {
            change(t.addColumn(col), 'input.table');
            next = [row, col + 1];
        }
        else if (name === 'removeRow') {
            change(t.removeRow(row), 'delete.table');
            next = [Math.min(row, live.w.table.rows - 1), col];
        }
        else {
            change(t.removeColumn(col), 'delete.table');
            next = [row, Math.min(col, live.w.table.columns - 1)];
        }
        enter(outer, ...next);
    };
    outer.addEventListener('mousedown', (e) => {
        const el = e.target;
        const link = el.closest('[data-href]');
        if (e.button !== 0)
            return;
        if (link && (e.metaKey || e.ctrlKey || live.w.locked)) {
            e.preventDefault();
            live.w.open(link.dataset.href);
            return;
        }
        const button = el.closest('[data-do]');
        if (button) {
            e.preventDefault();
            run(button.dataset.do);
            return;
        }
        const c = cell(e);
        if (live.w.locked || c === document.activeElement)
            return;
        e.preventDefault();
        if (!c)
            return;
        const r = document.caretRangeFromPoint?.(e.clientX, e.clientY);
        const row = Number(c.dataset.row), col = Number(c.dataset.col), raw = live.w.table.text(row, col);
        let at = raw.length;
        if (r && c.contains(r.startContainer)) {
            const b = document.createRange();
            b.setStart(c, 0);
            b.setEnd(r.startContainer, r.startOffset);
            at = rawOffset(raw, c.textContent, b.toString().length);
        }
        enter(outer, row, col, at);
    });
    outer.addEventListener('focusout', (e) => {
        const c = cell(e), to = e.relatedTarget;
        if (c?.isConnected)
            drawCell(c, live.w.table.text(Number(c.dataset.row), Number(c.dataset.col)));
        if (to && outer.contains(to))
            return;
        live.cell = null;
        const table = outer.querySelector('table');
        if (table) {
            table.style.tableLayout = '';
            for (const x of table.rows[0].cells)
                x.style.width = '';
        }
        view.requestMeasure();
    });
    outer.addEventListener('input', (e) => {
        const c = cell(e);
        if (!c)
            return;
        change(live.w.table.write(Number(c.dataset.row), Number(c.dataset.col), c.textContent), 'input.type');
        view.requestMeasure();
    });
    outer.addEventListener('keydown', (e) => {
        const c = cell(e);
        if (!c || !live.cell || e.isComposing || e.defaultPrevented)
            return;
        const [row, col] = live.cell, t = live.w.table, text = c.textContent, sel = document.getSelection();
        const go = (r, k, from, to) => { e.preventDefault(); enter(outer, r, k, from, to); };
        const all = (r, k) => go(r, k, 0, Infinity);
        const type = (s) => document.execCommand('insertText', false, s);
        if (e.metaKey || e.ctrlKey) {
            const key = e.key.toLowerCase(), mark = { b: '**', i: '*', e: '`' }[key];
            if (mark || key === 'k') {
                e.preventDefault();
                const s = sel.toString(), a = caret(c);
                if (key === 'k')
                    type(`[${s || 'text'}](https://)`);
                else
                    type(`${mark}${s}${mark}`);
                if (!s && mark)
                    place(c, a + mark.length);
                return;
            }
            // Undo, save and the view are the editor's; the cell's own undo would not be the file's.
            if (runScopeHandlersFor(view, e, key) || key === 'z')
                e.preventDefault();
            return;
        }
        const line = c.getBoundingClientRect(), at = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : line;
        const tall = at.height || 20;
        switch (e.key) {
            case '|':
                // Typed as in the file: on to the next cell. A pipe in the text is written \|.
                if (text.slice(0, caret(c)).endsWith('\\'))
                    return;
                e.preventDefault();
                if (text.trim() && col < t.columns - 1)
                    all(row, col + 1);
                return;
            case 'Tab':
                if (e.shiftKey) {
                    if (col)
                        all(row, col - 1);
                    else if (row)
                        all(row - 1, t.columns - 1);
                    else {
                        e.preventDefault();
                        leave(false);
                    }
                }
                else if (col < t.columns - 1)
                    all(row, col + 1);
                else if (row < t.rows - 1)
                    all(row + 1, 0);
                else {
                    e.preventDefault();
                    run('addRow');
                    enter(outer, row + 1, 0);
                }
                return;
            case 'Enter':
                e.preventDefault();
                if (e.shiftKey)
                    type('<br>');
                else if (row < t.rows - 1)
                    go(row + 1, col);
                else {
                    run('addRow');
                    enter(outer, row + 1, 0);
                }
                return;
            case 'Escape':
                e.preventDefault();
                leave(true);
                return;
            case 'ArrowUp':
                if (at.height && at.top - line.top > tall * 1.2)
                    return;
                if (row)
                    go(row - 1, col, caret(c));
                else {
                    e.preventDefault();
                    leave(false);
                }
                return;
            case 'ArrowDown':
                if (at.height && line.bottom - at.bottom > tall * 1.2)
                    return;
                if (row < t.rows - 1)
                    go(row + 1, col, caret(c));
                else {
                    e.preventDefault();
                    leave(true);
                }
                return;
            case 'ArrowLeft':
                if (!e.shiftKey && sel.isCollapsed && caret(c) === 0 && (row || col)) {
                    if (col)
                        go(row, col - 1);
                    else
                        go(row - 1, t.columns - 1);
                }
                return;
            case 'ArrowRight':
                if (!e.shiftKey && sel.isCollapsed && caret(c) === text.length && (row < t.rows - 1 || col < t.columns - 1)) {
                    if (col < t.columns - 1)
                        go(row, col + 1, 0);
                    else
                        go(row + 1, 0, 0);
                }
                return;
        }
    });
}
const runScopeHandlersFor = (view, e, key) => ['z', 'y', 's', '/', 'f'].includes(key) && runScopeHandlers(view, e, 'editor');
