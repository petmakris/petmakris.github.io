import { type EditorOptions, type MarkdownView } from './editor.js';
export interface MarkdownEditorHandle {
    focus(): void;
    scrollToLine(line: number): void;
}
export interface MarkdownEditorProps extends Omit<EditorOptions, 'parent' | 'doc' | 'view'> {
    value: string;
    view?: MarkdownView;
    className?: string;
}
/**
 * The editor as a React component. It mounts once: a new `value`, `view` or
 * `readOnly` is sent into the same editor, and a callback may change on every
 * render. The other options are read when it mounts.
 */
export declare const MarkdownEditor: import("react").ForwardRefExoticComponent<MarkdownEditorProps & import("react").RefAttributes<MarkdownEditorHandle>>;
