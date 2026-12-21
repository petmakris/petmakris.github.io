/** The tags that only lay out or mark text, with the attributes kept of each. Everything else leaves the block as code. */
const SIZE = ['width', 'height', 'align'];
const TAGS = {
    p: ['align'], div: ['align'], center: [], br: [], hr: [], span: [],
    h1: ['align'], h2: ['align'], h3: ['align'], h4: ['align'], h5: ['align'], h6: ['align'],
    b: [], strong: [], i: [], em: [], u: [], s: [], del: [], sub: [], sup: [], small: [], kbd: [], code: [],
    ul: [], ol: [], li: [], a: [], img: ['alt', 'title', ...SIZE], picture: [], source: ['media', 'type'],
    table: ['align'], thead: [], tbody: [], tr: ['align'], th: ['colspan', 'rowspan', ...SIZE], td: ['colspan', 'rowspan', ...SIZE],
};
const TAG = /<\/?([a-z][a-z0-9-]*)(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?\/?>/gi;
/** What a block of HTML draws: `shown`, or `empty` for a tag that only wraps what follows it, or null when it stays code. */
export function htmlKind(text) {
    let images = false;
    for (const m of text.matchAll(TAG)) {
        const tag = m[1].toLowerCase();
        if (!Object.hasOwn(TAGS, tag))
            return null;
        if (tag === 'img' || tag === 'hr')
            images = true;
    }
    const words = text.replace(TAG, '');
    // A comment, a tag that is not finished or one that is not closed as it should be.
    if (/<[!?/a-z]/i.test(words))
        return null;
    return images || words.trim() ? 'shown' : 'empty';
}
/** Only the first address of a list, because a document's own folder has one picture and not a set. */
const first = (srcset) => srcset.trim().split(/[\s,]+/)[0];
/** Builds the elements anew from the list above. Nothing of the text becomes markup by itself, so no script, style or
 *  handler comes through, and a document made by the parser loads and runs nothing. */
export function renderHtml(text, o, loaded) {
    const box = document.createElement('div');
    const copy = (from, to) => {
        for (const n of from.childNodes) {
            if (n.nodeType === Node.TEXT_NODE) {
                to.append(n.nodeValue ?? '');
                continue;
            }
            if (!(n instanceof Element))
                continue;
            const tag = n.localName;
            if (!Object.hasOwn(TAGS, tag)) {
                copy(n, to);
                continue;
            }
            // A link is a span, as in the rest of the document: a click places the cursor or opens the code, and ⌘-click goes there.
            const e = document.createElement(tag === 'a' ? 'span' : tag);
            for (const a of TAGS[tag]) {
                const v = n.getAttribute(a);
                if (v !== null)
                    e.setAttribute(a, v);
            }
            const href = tag === 'a' && n.getAttribute('href');
            if (href) {
                e.className = 'cm-lp-link';
                e.dataset.href = href;
                e.title = href;
            }
            if (tag === 'img') {
                const at = n.getAttribute('src'), src = at && o.resolveImage?.(at);
                if (!src) {
                    to.append(n.getAttribute('alt') ?? '');
                    continue;
                }
                e.className = 'cm-lp-img';
                e.addEventListener('load', loaded);
                e.src = src;
            }
            else if (tag === 'source') {
                const at = first(n.getAttribute('srcset') ?? ''), src = at && o.resolveImage?.(at);
                if (!src)
                    continue;
                e.setAttribute('srcset', src);
            }
            copy(n, e);
            to.append(e);
        }
    };
    copy(new DOMParser().parseFromString(text, 'text/html').body, box);
    return box;
}
/** The address, words and size of an `<img>` in a sentence, or null for any other tag. */
export function inlineImage(tag) {
    if (!/^<img\s/i.test(tag))
        return null;
    const get = (name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag); return m ? m[1] ?? m[2] ?? m[3] : ''; };
    const width = get('width');
    return { src: get('src'), alt: get('alt'), width: /^\d+(px|%)?$/.test(width) ? width : '' };
}
