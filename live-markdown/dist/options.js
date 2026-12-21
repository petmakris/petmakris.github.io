/** ⛔ or 🔴 stop, ⚠️ warn, ✅ ok, ℹ️ info, and GitHub's `[!NOTE]` family, read from the first 120 characters. */
export function calloutTone(text) {
    const head = text.slice(0, 120);
    const named = /^\s*>\s*\[!(\w+)\]/.exec(head)?.[1].toUpperCase();
    if (named === 'CAUTION')
        return 'stop';
    if (named === 'WARNING' || named === 'IMPORTANT')
        return 'warn';
    if (named === 'TIP')
        return 'ok';
    if (named === 'NOTE')
        return 'info';
    if (head.includes('⛔') || head.includes('🔴'))
        return 'stop';
    if (head.includes('⚠'))
        return 'warn';
    if (head.includes('✅'))
        return 'ok';
    if (head.includes('ℹ'))
        return 'info';
    return null;
}
const QUOTE = /(?<![\p{L}\p{N}"])"(?=[^\s"])[^"]{0,600}?[^\s"]"(?![\p{L}\p{N}"])|“[^“”]{1,600}”|„[^„“”]{1,600}[“”]|«[^«»]{1,600}»/gu;
/** The places of quoted words in a text, with their quotation marks. A lone mark, as in 5" wide, is none. */
export function quotes(text) {
    return [...text.matchAll(QUOTE)].map((m) => [m.index, m.index + m[0].length]);
}
/** Only web and mail addresses open: a document can hold a `javascript:` link. */
export function openInNewTab(href) {
    if (/^(https?:|mailto:)/i.test(href))
        window.open(href, '_blank', 'noopener');
}
/** Calls `fn` for each match, on a copy of the pattern so the caller's `lastIndex` is untouched. */
export function eachReference(text, refs, fn) {
    for (const r of refs ?? []) {
        const re = new RegExp(r.pattern.source, r.pattern.flags.replace(/[gy]/g, '') + 'g');
        for (const m of text.matchAll(re))
            if (m[0])
                fn(m.index, m.index + m[0].length, r.href?.(m[0]) ?? null);
    }
}
