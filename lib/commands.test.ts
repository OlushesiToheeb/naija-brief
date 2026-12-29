import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

describe("parseCommand", () => {
  it.each([
    ["Read more on this.", "more"],
    ["tell me more", "more"],
    ["I want the full story", "more"],
    ["Now go back to today", "back"],
    ["back to the brief", "back"],
    ["continue", "back"],
    ["Next story", "next"],
    ["skip this", "next"],
    ["previous one", "previous"],
    ["pause", "pause"],
    ["play", "play"],
  ])("hears %j as %s", (said, command) => {
    expect(parseCommand(said)).toBe(command);
  });

  it.each([
    "Tell me more about the strike",
    "Why did Bolt cut its commission?",
    "What happens next for the drivers who stopped using the app?",
    "Is Uber still in Nigeria?",
    "",
  ])("treats %j as a question, not a command", (said) => {
    expect(parseCommand(said)).toBeNull();
  });
});
