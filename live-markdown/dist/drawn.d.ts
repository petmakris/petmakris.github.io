import { type EditorState, type Extension } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';
import { type MarkdownOptions } from './options.js';
/** A formula, a diagram or a block of HTML: the whole of it in the text, the code in it, and what it is. */
export interface Code {
    from: number;
    to: number;
    codeFrom: number;
    codeTo: number;
    kind: 'formula' | 'block' | 'diagram' | 'html';
}
/** Draws code as a picture. A picture that takes time keeps the one before it until it is ready, so nothing jumps while the code is typed. */
export declare class DrawnWidget extends WidgetType {
    readonly code: string;
    readonly kind: Code['kind'];
    readonly o: MarkdownOptions;
    readonly done: Map<string, Element>;
    constructor(code: string, kind: Code['kind'], o: MarkdownOptions, done: Map<string, Element>);
    eq(w: DrawnWidget): boolean;
    toDOM(view: EditorView): HTMLElement;
    updateDOM(dom: HTMLElement, view: EditorView): boolean;
    private fill;
    ignoreEvent(): boolean;
}
/** The code of a picture in a small field beside it. It opens by a click, and the picture follows every letter. */
export declare function codeField(codes: (s: EditorState) => readonly Code[]): Extension;
