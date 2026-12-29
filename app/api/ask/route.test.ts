import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/store", () => ({
  loadBrief: async (date: string) =>
    date === "2026-11-29" ? { date, sections: [{ id: "tech", title: "Tech", stories: [] }] } : null,
}));
vi.mock("../../../lib/llm", () => ({ chat: async () => "an answer", mockMode: () => false }));

import { POST } from "./route";

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/ask", { method: "POST", body: JSON.stringify(body) }));
const messages = [{ role: "user", content: "what happened?" }];

describe("POST /api/ask", () => {
  it("answers a question about the whole brief", async () => {
    const res = await post({ date: "2026-11-29", messages });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply: "an answer" });
  });

  it.each([
    ["a story id that is not a string", { date: "2026-11-29", storyId: 7, messages }],
    ["a bad date", { date: "../x", messages }],
    ["no question", { date: "2026-11-29", messages: [] }],
    ["a reply as the last message", { date: "2026-11-29", messages: [{ role: "assistant", content: "x" }] }],
  ])("rejects %s", async (_name, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("returns 404 for a day with no brief and for an unknown story", async () => {
    expect((await post({ date: "2020-01-01", messages })).status).toBe(404);
    expect((await post({ date: "2026-11-29", storyId: "nope", messages })).status).toBe(404);
  });
});
