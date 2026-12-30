import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { extras } from './syntax.js';
/** GitHub-flavoured Markdown, with YAML front matter read as YAML and not as a rule and a heading. */
export function markdownSupport(o = {}) {
    return yamlFrontmatter({ content: markdown({ base: markdownLanguage, codeLanguages: o.codeLanguages, extensions: extras }) });
}
/** Colours inside fenced code, the same in both views. Each one is a variable of @petmakris/code-theme's stylesheet, which
 *  dist/live-markdown.css carries, so the palette is written once, in that package. */
const c = (kind) => `var(--code-${kind})`;
export const codeHighlight = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.operatorKeyword, t.self, t.definitionKeyword, t.moduleKeyword], color: c('keyword') },
    { tag: t.controlKeyword, color: c('control') },
    { tag: [t.string, t.special(t.string), t.docString], color: c('string') },
    { tag: t.regexp, color: c('regexp') },
    { tag: t.escape, color: c('escape') },
    { tag: [t.number, t.integer, t.float, t.unit], color: c('number') },
    { tag: [t.bool, t.null, t.atom, t.standard(t.variableName)], color: c('keyword') },
    { tag: [t.lineComment, t.blockComment, t.docComment, t.comment], color: c('comment') },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName)), t.macroName], color: c('function') },
    { tag: [t.typeName, t.className, t.namespace], color: c('type') },
    { tag: [t.variableName, t.definition(t.variableName), t.propertyName, t.attributeName, t.labelName], color: c('property') },
    { tag: [t.constant(t.variableName), t.constant(t.propertyName)], color: c('constant') },
    { tag: t.tagName, color: c('keyword') },
    { tag: t.angleBracket, color: c('tag') },
    { tag: t.invalid, color: c('invalid') },
]);
