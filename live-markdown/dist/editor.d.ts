import { type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { MarkdownOptions } from './options.js';
export type MarkdownView = 'live' | 'source';
export interface EditorOptions extends MarkdownOptions {
    parent: HTMLElement;
    doc?: string;
    view?: MarkdownView;
    readOnly?: boolean;
    autoFocus?: boolean;
    /** The text after an edit made in the editor. Text set with `setText` does not come back here. */
    onChange?: (text: string) => void;
    /** ⌘S. Without it the key is left to the page. */
    onSave?: () => void;
    /** Escape. Without it the key is left to the page. */
    onDone?: () => void;
    /** ⌘/ was pressed. Without it the editor switches the view itself. */
    onToggleView?: () => void;
    /** Own undo history. Off for a host that keeps one itself. */
    history?: boolean;
    /** Extra CodeMirror extensions, before the editor's own keys. */
    extensions?: Extension;
}
export interface MarkdownEditor {
    readonly editorView: EditorView;
    readonly view: MarkdownView;
    getText(): string;
    /** Replaces the text with the smallest edit, so the cursor and the scroll stay. */
    setText(text: string): void;
    /** Live and source are one editor: the cursor, the selection and undo survive the switch. */
    setView(view: MarkdownView): void;
    setReadOnly(readOnly: boolean): void;
    focus(): void;
    /** Puts the cursor on a line, counted from 1, and scrolls it into view. */
    scrollToLine(line: number): void;
    destroy(): void;
}
export declare function createEditor(o: EditorOptions): MarkdownEditor;
