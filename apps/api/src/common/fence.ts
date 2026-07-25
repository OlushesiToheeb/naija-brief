/**
 * Neutralize our own fence markers in untrusted feed text.
 *
 * Every prompt that embeds article text wraps it in <<<ARTICLE n>>> / <<<STORY>>>
 * / <<<BRIEFING>>> markers and tells the model to treat the contents as data.
 * That only holds if the text can't forge a marker of its own — so a crafted
 * article can't emit <<<END ARTICLE>>> to escape its block and pose as
 * instructions. Long dash runs are folded too, since they read as a section
 * break in the prompt.
 *
 * Shared by SummarizeService and ChatService so the two can't drift: a fence
 * that is stricter in one call path than another is a hole in the other.
 */
export function fence(text: string): string {
  return String(text || "")
    .replace(/<<<|>>>/g, "<·<")
    .replace(/-{3,}/g, "—");
}
