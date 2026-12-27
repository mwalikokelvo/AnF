export const ATTACHMENT_TYPES = [
  {label:'PDF',accept:'.pdf'},
  {label:'Books',accept:'.mobi,.azw3,.azw,.prc,.epub,.fb2,.cbz,.djvu'},
  {label:'Images',accept:'.png,.jpg,.jpeg,.webp'},
  {label:'Audio',accept:'.m4b,.mp3,.m4a,.ogg,.opus,.wav,.flac'},
  {label:'Code',accept:'.txt,.md,.markdown,.json,.csv,.log,.js,.ts,.tsx,.jsx,.py,.rs,.html,.htm,.css,.java,.c,.cpp,.h,.sql,.yaml,.yml'},
  {label:'Docs',accept:'.docx,.odt,.rtf,.txt,.md,.markdown,.html,.htm,.csv,.zip'},
] as const;
export const ATTACHMENT_ACCEPT = [...new Set(ATTACHMENT_TYPES.flatMap(t=>t.accept.split(',')))].join(',');
/** Every attachment format needs explicit provider consent before cloud
 *  use — documents, books, archives, audio, images, Markdown, CSV and
 *  code alike. Nothing travels silently. */
export const DOCUMENT_ATTACHMENT_RE =
  /\.(pdf|mobi|azw3|azw|prc|txt|epub|rtf|fb2|docx|odt|html|htm|md|markdown|cbz|djvu|zip|m4b|mp3|m4a|ogg|opus|wav|flac|png|jpg|jpeg|webp|csv|json|log|js|ts|tsx|jsx|py|rs|css|java|c|cpp|h|sql|yaml|yml)$/i;
/** What actually travels to a cloud provider for this attachment, so the
 *  consent prompt can say it truthfully. Mirrors ai.rs / claude.rs. */
export function attachmentTravel(name: string): 'whole' | 'excerpts' {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  // PDF and images travel as whole files (vision/document blocks);
  // small text/code files travel whole; everything else is read locally
  // and only selected excerpts (or audio metadata/chapters) travel.
  if (['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'whole';
  if (['csv', 'json', 'log', 'js', 'ts', 'tsx', 'jsx', 'py', 'rs', 'css',
    'java', 'c', 'cpp', 'h', 'sql', 'yaml', 'yml'].includes(ext)) return 'whole';
  return 'excerpts';
}
