const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#8217;": "’",
  "&#8216;": "‘",
  "&#8220;": "“",
  "&#8221;": "”",
  "&#8211;": "–",
  "&#8212;": "—",
  "&nbsp;": " ",
};

/**
 * Decode the entities that actually show up in Nigerian news feeds, then blank
 * anything left that still looks like one.
 *
 * The passes run in sequence on purpose: `&amp;` is substituted first, so a
 * double-encoded `&amp;lt;` correctly resolves to `<` rather than being eaten
 * by the catch-all. Collapsing this into a single scan would change that.
 */
export function decodeEntities(text: string): string {
  let out = text;
  for (const [entity, ch] of Object.entries(ENTITIES)) {
    out = out.split(entity).join(ch);
  }
  return out.replace(/&#\d+;|&\w+;/g, " ");
}
