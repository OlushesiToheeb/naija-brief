/**
 * Things a listener can say (or type) to steer the app instead of asking a
 * question. Anything that isn't one of these goes to the model as a question.
 */
export type Command = "more" | "back" | "next" | "previous" | "pause" | "play";

const PATTERNS: [Command, RegExp][] = [
  // "read more on this", "tell me more", "the full story", "go deeper"
  ["more", /\b((read|tell|give|hear|say) (me )?(some )?more|more (on|about) (this|that|it)|full story|go deeper|in full)\b/],
  // "go back to today", "back to the brief", "continue", "carry on"
  ["back", /\b(back to (today|the brief|the news)|go back|continue|carry on|keep going|resume)\b/],
  ["next", /\b(next( story| one)?|skip( this| it)?)\b/],
  ["previous", /\b(previous( story| one)?|last one|the one before)\b/],
  ["pause", /\b(pause|stop|hold on)\b/],
  ["play", /\b(play|start)\b/],
];

/** A question about a named thing, not an instruction: "more about the strike". */
const ASKS_ABOUT = /\b(about|on) (?!this\b|that\b|it\b|today\b)\w/;

export function parseCommand(text: string): Command | null {
  const said = text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  // Commands are short. A long sentence is a question, whatever words it uses.
  if (!said || said.split(" ").length > 7 || ASKS_ABOUT.test(said)) return null;
  return PATTERNS.find(([, pattern]) => pattern.test(said))?.[0] ?? null;
}
