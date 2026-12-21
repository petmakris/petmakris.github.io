import type { StateCommand } from '@codemirror/state';
/**
 * Markdown formatting as plain text edits. Nothing here parses: bold puts `**`
 * either side of the selection and leaves the words selected, as typing it would.
 */
export declare function wrapSelection(marker: string, placeholder: string): StateCommand;
/** Puts the marker round the selection, or takes it away when the selection is already inside one. */
export declare function toggleMark(marker: string, placeholder: string): StateCommand;
/** `[selection](https://)`, with the url selected so the next keystrokes replace it. */
export declare const insertLink: StateCommand;
export interface TextChange {
    from: number;
    to: number;
    insert: string;
}
/**
 * The smallest single edit that turns `from` into `to`. Text that arrives from
 * outside the editor lands where it changed, and the cursor elsewhere stays put.
 */
export declare function minimalChange(from: string, to: string): TextChange | null;
