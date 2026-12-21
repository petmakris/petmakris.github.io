import { type EditorState, type Extension } from '@codemirror/state';
import { type DecorationSet } from '@codemirror/view';
import { type MarkdownOptions } from './options.js';
export declare function buildSourceDecorations(state: EditorState, o?: MarkdownOptions): DecorationSet;
export declare function sourceView(o?: MarkdownOptions): Extension;
