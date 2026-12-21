import { StateEffect, StateField } from '@codemirror/state';
import { WidgetType, showTooltip } from '@codemirror/view';
import { htmlKind, renderHtml } from './html.js';
import { openInNewTab } from './options.js';
/** Opens the field with the code of what starts at a place, or closes it. */
const edit = StateEffect.define();
/** Draws code as a picture. A picture that takes time keeps the one before it until it is ready, so nothing jumps while the code is typed. */
export class DrawnWidget extends WidgetType {
    code;
    kind;
    o;
    done;
    constructor(code, kind, o, done) {
        super();
        this.code = code;
        this.kind = kind;
        this.o = o;
        this.done = done;
    }
    eq(w) { return w.code === this.code && w.kind === this.kind; }
    toDOM(view) {
        const dom = document.createElement(this.kind === 'formula' ? 'span' : 'div');
        dom.className = `cm-lp-drawn cm-lp-${this.kind}`;
        this.fill(dom, view);
        dom.addEventListener('mousedown', (e) => {
            if (e.button !== 0)
                return;
            e.preventDefault();
            const link = e.target.closest('[data-href]');
            if (link && (e.metaKey || e.ctrlKey || view.state.readOnly))
                return (this.o.openLink ?? openInNewTab)(link.dataset.href);
            if (view.state.readOnly)
                return;
            const at = view.posAtDOM(dom);
            view.dispatch({ selection: { anchor: at }, effects: edit.of(at) });
        });
        return dom;
    }
    updateDOM(dom, view) {
        if (!dom.classList.contains(`cm-lp-${this.kind}`))
            return false;
        this.fill(dom, view);
        return true;
    }
    fill(dom, view) {
        dom.dataset.code = this.code;
        const show = (e) => { dom.classList.remove('cm-lp-bad'); dom.title = ''; dom.replaceChildren(e); };
        const bad = (e) => {
            dom.classList.add('cm-lp-bad');
            dom.title = e instanceof Error ? e.message : String(e);
            if (!dom.firstChild)
                dom.textContent = this.code;
        };
        try {
            if (this.kind === 'html')
                return show(renderHtml(this.code, this.o, () => view.requestMeasure()));
            if (this.kind !== 'diagram')
                return show(this.o.renderFormula(this.code, this.kind === 'block'));
            const ready = this.done.get(this.code);
            if (ready)
                return show(ready.cloneNode(true));
            this.o.renderDiagram(this.code).then((e) => {
                if (this.done.size > 200)
                    this.done.clear();
                this.done.set(this.code, e);
                if (dom.dataset.code === this.code) {
                    show(e.cloneNode(true));
                    view.requestMeasure();
                }
            }, (e) => { if (dom.dataset.code === this.code) {
                bad(e);
                view.requestMeasure();
            } });
        }
        catch (e) {
            bad(e);
        }
    }
    ignoreEvent() { return true; }
}
/** The code of a picture in a small field beside it. It opens by a click, and the picture follows every letter. */
export function codeField(codes) {
    const at = (s, pos) => codes(s).find((c) => c.from === pos);
    const tooltip = (pos, kind) => ({
        pos, above: kind === 'formula',
        create(view) {
            const dom = document.createElement('div'), area = document.createElement('textarea');
            const now = () => at(view.state, view.state.field(field)?.pos ?? -1);
            const size = () => { area.rows = Math.min(16, area.value.split('\n').length); }; // for a browser without field-sizing
            dom.className = 'cm-lp-address cm-lp-code-field';
            area.spellcheck = false;
            area.setAttribute('aria-label', { diagram: 'Diagram', html: 'HTML', formula: 'Formula', block: 'Formula' }[kind]);
            const c = now();
            // The line breaks beside `$$` are not part of the formula.
            const [, before, code, after] = /^(\s*)([^]*?)(\s*)$/.exec(c ? view.state.sliceDoc(c.codeFrom, c.codeTo) : '');
            area.value = code;
            size();
            const close = () => { view.dispatch({ effects: edit.of(null) }); view.focus(); };
            area.addEventListener('input', () => {
                size();
                const c = now(), text = kind === 'formula' ? area.value.replace(/\s*\n\s*/g, ' ').trim() : kind === 'block' ? area.value.trim() : area.value.trimEnd();
                // Code that would end the formula, the diagram or the HTML early is not written, and neither is a tag that is half typed.
                if (!c || !text.trim() || (kind === 'html' ? /\n\s*\n/.test(text) || !/^\s*</.test(text) || htmlKind(text) !== 'shown' : kind === 'diagram' ? /^\s*(```|~~~)/m.test(text) : /(?<!\\)\$|(?<!\\)(\\\\)*\\$/.test(text) || /\n\s*\n/.test(text)))
                    return;
                view.dispatch({ changes: { from: c.codeFrom, to: c.codeTo, insert: before + text + after }, userEvent: 'input.code' });
            });
            area.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' || (e.key === 'Enter' && (kind === 'formula' || e.metaKey || e.ctrlKey))) {
                    e.preventDefault();
                    close();
                }
            });
            area.addEventListener('blur', () => setTimeout(() => { if (dom.isConnected && document.activeElement !== area && document.hasFocus())
                view.dispatch({ effects: edit.of(null) }); }));
            dom.append(area);
            return {
                dom,
                getCoords(pos) {
                    const el = [...view.contentDOM.querySelectorAll('.cm-lp-drawn')].find((e) => view.posAtDOM(e) === pos);
                    return el?.getBoundingClientRect() ?? view.coordsAtPos(pos, 1) ?? { left: 0, right: 0, top: 0, bottom: 0 };
                },
                mount() { area.focus(); area.setSelectionRange(area.value.length, area.value.length); },
            };
        },
    });
    const field = StateField.define({
        create: () => null,
        update(v, tr) {
            for (const e of tr.effects)
                if (e.is(edit)) {
                    const c = e.value === null ? null : at(tr.state, e.value);
                    v = c ? tooltip(c.from, c.kind) : null;
                }
            if (!v || !tr.docChanged)
                return v;
            const pos = tr.changes.mapPos(v.pos, -1);
            return at(tr.state, pos) ? (pos === v.pos ? v : { ...v, pos }) : null;
        },
        provide: (f) => showTooltip.from(f),
    });
    return field;
}
