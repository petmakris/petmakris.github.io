import { HighlightStyle, type LanguageSupport } from '@codemirror/language';
import type { MarkdownOptions } from './options.js';
/** GitHub-flavoured Markdown, with YAML front matter read as YAML and not as a rule and a heading. */
export declare function markdownSupport(o?: MarkdownOptions): LanguageSupport;
/** Colours inside fenced code, the same in both views. */
export declare const codeHighlight: HighlightStyle;
