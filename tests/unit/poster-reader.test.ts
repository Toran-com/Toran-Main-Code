import { describe, expect, it, vi } from "vitest";
import {
  MAX_MESSAGE_CHARS,
  PAGE_ANSWER_TOKENS,
  readMessage,
  readPage,
  readPoster,
  toEventInputs,
} from "@/lib/poster-reader";
import { posterFrom } from "@/lib/posters";

const TODAY = "2026-10-25";

const answer = {
  events: [
    {
      title: "Diwali Lakshmi puja",
      title_gu: "દિવાળી લક્ષ્મી પૂજન",
      date: "2026-11-14",
      time: "18:30",
      summary: "Lakshmi puja and aarti, with prasad afterwards.",
      summary_gu: "",
      kind: "festival",
    },
    {
      title: "Annakut darshan",
      title_gu: "",
      date: "2026-11-15",
      time: "",
      summary: "",
      summary_gu: "",
      kind: "aarti",
    },
  ],
};

describe("toEventInputs", () => {
  it("turns Claude's answer into what the poster form sends", () => {
    expect(toEventInputs(answer, TODAY)).toEqual([
      {
        title: "Diwali Lakshmi puja",
        date: "2026-11-14",
        time: "18:30",
        summary: "Lakshmi puja and aarti, with prasad afterwards.",
        repeat: "none",
        until: "",
        title_gu: "દિવાળી લક્ષ્મી પૂજન",
        summary_gu: "",
        kind: "festival",
      },
      {
        title: "Annakut darshan",
        date: "2026-11-15",
        time: "",
        summary: "",
        repeat: "none",
        until: "",
        title_gu: "",
        summary_gu: "",
        kind: "aarti",
      },
    ]);
  });

  it("drops past, undated and nameless events", () => {
    const events = toEventInputs(
      {
        events: [
          { ...answer.events[0], date: "2026-10-20" },
          { ...answer.events[0], date: "14 November" },
          { ...answer.events[0], title: "  " },
          "not an event",
        ],
      },
      TODAY,
    );
    expect(events).toEqual([]);
  });

  it("treats an unreadable time as all day, and guesses an unknown kind", () => {
    const [event] = toEventInputs(
      {
        events: [{ ...answer.events[0], time: "6.30pm", kind: "party" }],
      },
      TODAY,
    );
    expect(event.time).toBe("");
    expect(event.kind).toBe("festival");
  });

  it("keeps text within the form's limits", () => {
    const [event] = toEventInputs(
      { events: [{ ...answer.events[0], summary: "x".repeat(500) }] },
      TODAY,
    );
    expect(event.summary).toHaveLength(280);
  });

  it("returns nothing for an answer of the wrong shape", () => {
    expect(toEventInputs(null, TODAY)).toEqual([]);
    expect(toEventInputs({ events: "none" }, TODAY)).toEqual([]);
  });
});

function fakeClient(reply: object) {
  const create = vi.fn().mockResolvedValue(reply);
  return { create, client: { beta: { messages: { create } } } as never };
}

const picture = { data: Buffer.from("poster"), type: "image/jpeg" as const };
const context = { mandir: "Shree Example Mandir, Leicester", today: TODAY };

describe("readPoster", () => {
  it("sends the picture and reads the events off the answer", async () => {
    const { create, client } = fakeClient({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(answer) }],
    });
    const read = await readPoster(picture, context, client);
    expect(read.ok && read.events.map((e) => e.title)).toEqual([
      "Diwali Lakshmi puja",
      "Annakut darshan",
    ]);
    const request = create.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.format.type).toBe("json_schema");
    expect(request.messages[0].content[0]).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: Buffer.from("poster").toString("base64"),
      },
    });
    // Told the mandir and the date, and to leave people out.
    expect(request.system).toContain("Shree Example Mandir, Leicester");
    expect(request.system).toContain(TODAY);
    expect(request.system).toContain("phone number");
  });

  it("sends a PDF as a document", async () => {
    const { create, client } = fakeClient({
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"events":[]}' }],
    });
    await readPoster(
      { data: Buffer.from("%PDF"), type: "application/pdf" },
      context,
      client,
    );
    expect(create.mock.calls[0][0].messages[0].content[0].type).toBe(
      "document",
    );
  });

  it("says so when Claude declines", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", content: [] });
    expect(await readPoster(picture, context, client)).toEqual({
      ok: false,
      error: "refused",
    });
  });

  it("says so when the request fails", async () => {
    const create = vi.fn().mockRejectedValue(new Error("network"));
    const client = { beta: { messages: { create } } } as never;
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readPoster(picture, context, client)).toEqual({
      ok: false,
      error: "failed",
      fault: { kind: "busy", said: "network" },
    });
  });
});

describe("readMessage", () => {
  it("sends the pasted message as text and reads the events", async () => {
    const { create, client } = fakeClient({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(answer) }],
    });
    const message = "Jai Shri Krishna 🙏 Diwali Lakshmi puja Sun 8 Nov 6.30pm";
    const read = await readMessage(message, context, client);
    expect(read.ok && read.events).toHaveLength(2);
    const request = create.mock.calls[0][0];
    expect(request.messages[0].content).toHaveLength(1);
    expect(request.messages[0].content[0].type).toBe("text");
    expect(request.messages[0].content[0].text).toContain(message);
    expect(request.system).toContain("WhatsApp");
    expect(request.system).toContain("phone number");
  });

  it("sends at most the longest message allowed", async () => {
    const { create, client } = fakeClient({
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"events":[]}' }],
    });
    await readMessage("x".repeat(MAX_MESSAGE_CHARS + 500), context, client);
    const text: string = create.mock.calls[0][0].messages[0].content[0].text;
    expect(text.length).toBeLessThan(MAX_MESSAGE_CHARS + 100);
  });
});

describe("a poster read by machine", () => {
  it("keeps its mark through the queue", () => {
    const stored = {
      ...toEventInputs(answer, TODAY)[0],
      from: "whatsapp",
      link: "",
      read: "machine",
    };
    expect(posterFrom(stored)?.read).toBe("machine");
  });
});

describe("readPage", () => {
  it("sends a page's words with the chosen model and a shorter answer, and says what it used", async () => {
    const { create, client } = fakeClient({
      model: "claude-haiku-5-5",
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(answer) }],
      usage: {
        input_tokens: 2500,
        cache_read_input_tokens: 500,
        output_tokens: 900,
      },
    });
    const read = await readPage(
      "Diwali on 8 November at 6.30pm",
      {
        ...context,
        url: "https://mandir.example.org/festivals",
        model: "claude-haiku-5-5",
      },
      client,
    );
    expect(read.ok && read.events).toHaveLength(2);
    expect(read.usage).toEqual({
      model: "claude-haiku-5-5",
      input_tokens: 3000,
      output_tokens: 900,
    });
    const request = create.mock.calls[0][0];
    expect(request.model).toBe("claude-haiku-5-5");
    expect(request.max_tokens).toBe(PAGE_ANSWER_TOKENS);
    expect(request.messages[0].content[0].text).toContain(
      "https://mandir.example.org/festivals",
    );
    expect(request.system).toContain("web pages");
  });

  it("says what a declined read used too", async () => {
    const { client } = fakeClient({
      model: "claude-opus-5-5",
      stop_reason: "refusal",
      content: [],
      usage: { input_tokens: 100, output_tokens: 0 },
    });
    expect(
      await readPage(
        "x",
        { ...context, url: "https://x.example/", model: "claude-opus-5-5" },
        client,
      ),
    ).toEqual({
      ok: false,
      error: "refused",
      usage: { model: "claude-opus-5-5", input_tokens: 100, output_tokens: 0 },
    });
  });
});
