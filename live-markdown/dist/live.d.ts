import { EditorState, type Extension } from '@codemirror/state';
import { type DecorationSet } from '@codemirror/view';
import { type MarkdownOptions } from './options.js';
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
export declare const setLiveFocus: import("@codemirror/state").StateEffectType<boolean>;
/** What the live view draws for a state. `typed` holds the line breaks to draw as breaks. */
export declare function buildLiveDecorations(state: EditorState, focused: boolean, o?: MarkdownOptions, typed?: readonly number[]): DecorationSet;
export declare function livePreview(o?: MarkdownOptions): Extension;
