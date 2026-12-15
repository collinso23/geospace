// Types for docPointers.mjs (plain Node, so check-links.mjs can run it without packages).
export const DOCS: string[];
export function pointerProblems(docs: { file: string; text: string }[], sources: string[]): { checked: number; problems: string[] };
export function checkPointers(root: string): { checked: number; problems: string[] };
