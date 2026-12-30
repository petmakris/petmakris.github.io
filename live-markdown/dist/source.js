import { StateField } from '@codemirror/state';
import { Decoration, EditorView, highlightActiveLine, highlightActiveLineGutter, lineNumbers } from '@codemirror/view';
import { HighlightStyle, ensureSyntaxTree, foldGutter, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { calloutTone, eachReference } from './options.js';
import { codeHighlight, markdownSupport } from './language.js';
/** Source view: every byte visible, coloured, with line numbers and folding. */
const markdownHighlight = HighlightStyle.define([
    { tag: t.heading1, fontWeight: '750', color: 'var(--lm-text)', fontSize: '1.14em' },
    { tag: t.heading2, fontWeight: '700', color: 'var(--lm-text)', fontSize: '1.07em' },
    { tag: [t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: '700', color: 'var(--lm-text)' },
    { tag: t.processingInstruction, color: 'var(--lm-faint)', fontWeight: '500' },
    { tag: t.strong, fontWeight: '700', color: 'var(--lm-text)' },
    { tag: t.emphasis, fontStyle: 'italic', color: 'var(--lm-text)' },
    { tag: t.strikethrough, textDecoration: 'line-through' },
    { tag: t.link, color: 'var(--lm-accent)' },
    { tag: t.url, color: 'var(--lm-muted)', textDecoration: 'underline' },
    { tag: t.monospace, class: 'cm-src-mono' },
    { tag: [t.quote, t.list], color: 'var(--lm-body)' },
    { tag: [t.contentSeparator, t.meta], color: 'var(--lm-muted)' },
]);
export function buildSourceDecorations(state, o = {}) {
    const doc = state.doc;
    const tone = o.calloutTone ?? calloutTone;
    const out = [];
    const everyLine = (from, to, cls) => {
        for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++)
            out.push(Decoration.line({ class: cls }).range(doc.line(n).from));
    };
    ensureSyntaxTree(state, doc.length, 500)?.iterate({
        enter: (n) => {
            if (n.name === 'Blockquote') {
                everyLine(n.from, n.to, `cm-src-bq cm-src-bq--${tone(doc.sliceString(n.from, Math.min(n.to, n.from + 160))) ?? 'plain'}`);
            }
            else if (/^(ATXHeading[1-6]|SetextHeading[12])$/.test(n.name)) {
                everyLine(n.from, n.to, 'cm-src-h');
                if (n.name === 'ATXHeading1' || n.name === 'ATXHeading2')
                    out.push(Decoration.line({ class: 'cm-src-hline' }).range(doc.lineAt(n.from).from));
            }
            else if (n.name === 'FencedCode' || n.name === 'CodeBlock') {
                everyLine(n.from, n.to, 'cm-src-code');
                return false;
            }
            else if (n.name === 'Table') {
                everyLine(n.from, n.to, 'cm-src-table');
                return false;
            }
        },
    });
    eachReference(doc.toString(), o.references, (from, to) => out.push(Decoration.mark({ class: 'cm-src-ref' }).range(from, to)));
    return Decoration.set(out, true);
}
export function sourceView(o = {}) {
    return [
        markdownSupport(o),
        lineNumbers(),
        foldGutter({ openText: '▾', closedText: '▸' }),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        syntaxHighlighting(markdownHighlight),
        syntaxHighlighting(codeHighlight),
        StateField.define({
            create: (s) => buildSourceDecorations(s, o),
            update: (d, tr) => (tr.docChanged ? buildSourceDecorations(tr.state, o) : d),
            provide: (f) => EditorView.decorations.from(f),
        }),
    ];
}
