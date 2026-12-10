/** "A", "a", "Letter A", "The Letter A", "“A”", "#7", "7" → the character, else null */
export function letterOf(displayName: string): string | null {
  const s = displayName.trim().replace(/^["'“”‘’«»]+|["'“”‘’«».!]+$/g, "");
  const m = /^(?:the\s+)?(?:letter|number|#)?\s*([a-z0-9])$/i.exec(s);
  return m ? m[1].toUpperCase() : null;
}
