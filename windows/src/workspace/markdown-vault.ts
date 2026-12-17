// Compatibility import; domain logic is implemented once in shared/domain
// so other apps can reuse the same Markdown-vault core. The desktop zip
// adapter and panel are a named follow-up — this re-export is not UI wiring.
export * from '../../../shared/domain/markdown-vault';
