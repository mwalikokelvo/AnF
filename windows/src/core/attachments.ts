export const ATTACHMENT_TYPES = [
  {label:'PDF',accept:'.pdf'},
  {label:'Books',accept:'.mobi,.epub,.fb2'},
  {label:'Images',accept:'.png,.jpg,.jpeg'},
  {label:'Code',accept:'.txt,.md,.json,.csv,.log,.js,.ts,.tsx,.jsx,.py,.rs,.html,.css,.java,.c,.cpp,.h,.sql,.yaml,.yml'},
  {label:'Docs',accept:'.docx,.rtf,.txt,.md,.csv'},
] as const;
export const ATTACHMENT_ACCEPT = [...new Set(ATTACHMENT_TYPES.flatMap(t=>t.accept.split(',')))].join(',');
/** Formats whose excerpts need explicit provider consent before cloud use. */
export const DOCUMENT_ATTACHMENT_RE = /\.(pdf|mobi|azw|txt|epub|rtf|fb2|docx)$/i;
