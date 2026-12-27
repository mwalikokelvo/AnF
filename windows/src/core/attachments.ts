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
/** PDFs up to this size travel whole; above it the native reader's
 *  selected excerpts travel instead (mirrors ai.rs / claude.rs). */
export const WHOLE_PDF_MAX_BYTES = 12 * 1024 * 1024;
/** What actually travels to a cloud provider for this attachment, so the
 *  consent prompt can say it truthfully. Mirrors ai.rs / claude.rs:
 *  PDF/images/small text whole, audio metadata and chapters only,
 *  everything else selected excerpts — and a PDF over 12 MB travels as
 *  excerpts, never as the whole file the prompt used to promise. */
export function attachmentTravel(name: string, size?: number):
  'whole' | 'excerpts' | 'metadata' {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['m4b', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac'].includes(ext)) return 'metadata';
  if (ext === 'pdf') {
    return size !== undefined && size > WHOLE_PDF_MAX_BYTES ? 'excerpts' : 'whole';
  }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'whole';
  if (['csv', 'json', 'log', 'js', 'ts', 'tsx', 'jsx', 'py', 'rs', 'css',
    'java', 'c', 'cpp', 'h', 'sql', 'yaml', 'yml'].includes(ext)) return 'whole';
  return 'excerpts';
}
/** Consent wording for what travels. When a PDF's size is unknown the
 *  wording names both cases instead of promising the whole file. */
export function attachmentTravelLabel(name: string, size?: number): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf' && size === undefined) {
    return 'the whole file (or selected excerpts if it is over 12 MB)';
  }
  const travel = attachmentTravel(name, size);
  return travel === 'whole' ? 'the whole file'
    : travel === 'metadata' ? 'its metadata and chapters (not the audio itself)'
    : 'selected excerpts';
}
