const DOLLAR = 36, BRACKET = 91, CARET = 94, NOTE = /^\[\^([^\]\s]{1,60})\]/;
/** `$x$` in a line and `$$x$$`, also over several lines. A price is none: the first mark has no space after it, and the
 *  last has no space before it and no digit after it. */
function math(cx, next, pos) {
    if (next !== DOLLAR)
        return -1;
    const two = cx.char(pos + 1) === DOLLAR, size = two ? 2 : 1, start = pos + size, text = cx.slice(start, cx.end);
    if (!two && /^\s|^$/.test(text))
        return -1;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\\') {
            i++;
            continue;
        }
        if (text[i] !== '$')
            continue;
        if (two ? text[i + 1] !== '$' : /\s/.test(text[i - 1] ?? ' ') || /\d/.test(text[i + 1] ?? '')) {
            if (two)
                continue;
            return -1;
        }
        if (!text.slice(0, i).trim())
            return -1;
        const end = start + i;
        return cx.addElement(cx.elt(two ? 'DisplayMath' : 'InlineMath', pos, end + size, [cx.elt('MathMark', pos, start), cx.elt('MathMark', end, end + size)]));
    }
    return -1;
}
/** `$$` on a line, the formula, and `$$` at the end of a line. A blank line before that end makes it plain text. */
function mathBlock(cx, line) {
    if (line.pos !== 0 || !/^\$\$(?!.*\$\$)/.test(line.text))
        return false;
    const from = cx.lineStart;
    let text = line.text, end = from + line.text.length;
    while (cx.nextLine() && line.text.trim()) {
        text += `\n${line.text}`;
        end = cx.lineStart + line.text.length;
        if (!/\$\$\s*$/.test(line.text))
            continue;
        cx.nextLine();
        end -= text.length - text.trimEnd().length;
        cx.addElement(text.slice(2).trim().length > 2
            ? cx.elt('DisplayMath', from, end, [cx.elt('MathMark', from, from + 2), cx.elt('MathMark', end - 2, end)])
            : cx.elt('Paragraph', from, end));
        return true;
    }
    cx.addElement(cx.elt('Paragraph', from, end, cx.parser.parseInline(text, from)));
    return true;
}
/** `[^name]: text`, up to a blank line or the start of another block. */
function note(cx, line) {
    const mark = line.pos === 0 && /^\[\^[^\]\s]{1,60}\]:[ \t]+(?=\S)/.exec(line.text);
    if (!mark)
        return false;
    const from = cx.lineStart, words = from + mark[0].length;
    let text = line.text.slice(mark[0].length), end = from + line.text.length;
    while (cx.nextLine() && !/^\s*$|^\s{0,3}(\[\^[^\]\s]+\]:|#{1,6}\s|```|~~~|>|[-*+]\s|\d+[.)]\s|<)/.test(line.text)) {
        text += `\n${line.text}`;
        end = cx.lineStart + line.text.length;
    }
    cx.addElement(cx.elt('FootnoteDefinition', from, end, [cx.elt('FootnoteMark', from, words), cx.elt('Paragraph', words, end, cx.parser.parseInline(text, words))]));
    return true;
}
/** Formulas and footnotes, which Markdown's own grammar does not have. */
export const extras = {
    defineNodes: ['InlineMath', 'DisplayMath', 'MathMark', 'FootnoteReference', 'FootnoteMark', { name: 'FootnoteDefinition', block: true }],
    parseInline: [
        { name: 'Math', parse: math, before: 'Escape' },
        {
            name: 'FootnoteReference', before: 'Link',
            parse(cx, next, pos) {
                if (next !== BRACKET || cx.char(pos + 1) !== CARET)
                    return -1;
                const m = NOTE.exec(cx.slice(pos, Math.min(cx.end, pos + 64)));
                return m ? cx.addElement(cx.elt('FootnoteReference', pos, pos + m[0].length)) : -1;
            },
        },
    ],
    parseBlock: [
        { name: 'MathBlock', parse: mathBlock, before: 'HTMLBlock', endLeaf: (_cx, line) => /^\$\$\s*$/.test(line.text) },
        { name: 'FootnoteDefinition', parse: note, before: 'HTMLBlock', endLeaf: (_cx, line) => /^\[\^[^\]\s]{1,60}\]:[ \t]+\S/.test(line.text) },
    ],
};
