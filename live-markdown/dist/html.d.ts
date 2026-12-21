import type { MarkdownOptions } from './options.js';
/** What a block of HTML draws: `shown`, or `empty` for a tag that only wraps what follows it, or null when it stays code. */
export declare function htmlKind(text: string): 'shown' | 'empty' | null;
/** Builds the elements anew from the list above. Nothing of the text becomes markup by itself, so no script, style or
 *  handler comes through, and a document made by the parser loads and runs nothing. */
export declare function renderHtml(text: string, o: MarkdownOptions, loaded: () => void): Element;
/** The address, words and size of an `<img>` in a sentence, or null for any other tag. */
export declare function inlineImage(tag: string): {
    src: string;
    alt: string;
    width: string;
} | null;
