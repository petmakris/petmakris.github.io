import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { createEditor } from './editor.js';
/**
 * The editor as a React component. It mounts once: a new `value`, `view` or
 * `readOnly` is sent into the same editor, and a callback may change on every
 * render. The other options are read when it mounts.
 */
export const MarkdownEditor = forwardRef(function MarkdownEditor(props, ref) {
    const { value, view = 'live', readOnly = false, className } = props;
    const host = useRef(null);
    const editor = useRef(null);
    const latest = useRef(props);
    latest.current = props;
    useImperativeHandle(ref, () => ({
        focus: () => editor.current?.focus(),
        scrollToLine: (line) => editor.current?.scrollToLine(line),
    }), []);
    useEffect(() => {
        const p = latest.current;
        const e = createEditor({
            ...p,
            parent: host.current,
            doc: p.value,
            onChange: (text) => latest.current.onChange?.(text),
            onSave: p.onSave && (() => latest.current.onSave?.()),
            onDone: p.onDone && (() => latest.current.onDone?.()),
            onToggleView: p.onToggleView && (() => latest.current.onToggleView?.()),
        });
        editor.current = e;
        return () => { e.destroy(); editor.current = null; };
    }, []);
    useEffect(() => editor.current?.setView(view), [view]);
    useEffect(() => editor.current?.setReadOnly(readOnly), [readOnly]);
    useEffect(() => editor.current?.setText(value), [value]);
    // The editor's own classes go on an inner element, so React never rewrites them.
    return createElement('div', { className }, createElement('div', { ref: host }));
});
