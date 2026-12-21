import type { ChangeSpec } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';
/**
 * Tables. A table is always drawn, and a click in a cell edits that cell: what
 * is typed goes into the file at that cell and nothing else on the line changes.
 */
export interface Span {
    from: number;
    to: number;
}
interface Row {
    start: number;
    open: boolean;
    close: boolean;
    cells: Span[];
}
/** What stands before a row: the marks of a quote and the spaces of a list item. */
export declare const ROW_LEAD: RegExp;
/** Where the cells of a line are, with their spaces. A pipe belongs to a cell only when it is written `\|`. */
export declare function splitRow(line: string): Row;
/** The text of each cell of a line, with `\|` read as a pipe. */
export declare function tableCells(line: string): string[];
/** A table's text with the edits a person makes to it. Row 0 is the header; every edit is a change of the text. */
export declare class TableText {
    readonly src: string;
    readonly lines: string[];
    readonly starts: number[];
    readonly columns: number;
    constructor(src: string);
    get rows(): number;
    lineOf(row: number): number;
    text(row: number, col: number): string;
    align(col: number): "" | "center" | "right";
    /** The row, the column and the place in the cell's text of a place in the table's text. */
    at(pos: number): {
        row: number;
        col: number;
        offset: number;
    };
    write(row: number, col: number, text: string): ChangeSpec[];
    addRow(after: number): ChangeSpec[];
    removeRow(row: number): ChangeSpec[];
    addColumn(after: number): ChangeSpec[];
    removeColumn(col: number): ChangeSpec[];
}
/** The place in the Markdown of a place in the drawn text: both are walked, and marks that are not drawn are passed. */
export declare function rawOffset(raw: string, drawn: string, offset: number): number;
export declare class TableWidget extends WidgetType {
    readonly src: string;
    readonly cls: string;
    readonly lead: number;
    readonly locked: boolean;
    readonly on: number;
    readonly open: (href: string) => void;
    readonly table: TableText;
    constructor(src: string, cls: string, lead: number, locked: boolean, on: number, open: (href: string) => void);
    eq(o: TableWidget): boolean;
    get estimatedHeight(): number;
    ignoreEvent(): boolean;
    toDOM(view: EditorView): HTMLDivElement;
    updateDOM(outer: HTMLElement): boolean;
    destroy(outer: HTMLElement): void;
    private dress;
    private draw;
}
/** Puts the cursor in the cell at a place in the document, once the table there is drawn. */
export declare function enterTable(view: EditorView, from: number, pos: number, tries?: number): void;
export {};
