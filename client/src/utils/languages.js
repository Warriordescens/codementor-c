import hljs from 'highlight.js/lib/core';
import cLang from 'highlight.js/lib/languages/c';
import javaLang from 'highlight.js/lib/languages/java';
import pythonLang from 'highlight.js/lib/languages/python';

hljs.registerLanguage('c', cLang);
hljs.registerLanguage('java', javaLang);
hljs.registerLanguage('python', pythonLang);

export const LANGUAGES = {
  c: { id: 'c', name: 'C', ext: 'c', hljs: 'c', label: 'ANSI C' },
  java: { id: 'java', name: 'Java', ext: 'java', hljs: 'java', label: 'Java' },
  python: { id: 'python', name: 'Python', ext: 'py', hljs: 'python', label: 'Python 3' },
};

export const LANGUAGE_LIST = Object.values(LANGUAGES);

export function getLanguageMeta(id) {
  return LANGUAGES[id] || LANGUAGES.c;
}

export function highlightCode(code, languageId) {
  if (!code) return '&nbsp;';
  return hljs.highlight(code, { language: getLanguageMeta(languageId).hljs, ignoreIllegals: true }).value;
}
