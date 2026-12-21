import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { extras } from './syntax.js';
/** GitHub-flavoured Markdown, with YAML front matter read as YAML and not as a rule and a heading. */
export function markdownSupport(o = {}) {
    return yamlFrontmatter({ content: markdown({ base: markdownLanguage, codeLanguages: o.codeLanguages, extensions: extras }) });
}
/** Colours inside fenced code, the same in both views. */
export const codeHighlight = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.operatorKeyword], color: 'var(--lm-code-keyword)' },
    { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--lm-code-string)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--lm-code-number)' },
    { tag: [t.lineComment, t.blockComment, t.docComment], color: 'var(--lm-faint)', fontStyle: 'italic' },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName)], color: 'var(--lm-code-name)' },
    { tag: [t.typeName, t.className, t.tagName, t.propertyName, t.attributeName], color: 'var(--lm-code-type)' },
]);
