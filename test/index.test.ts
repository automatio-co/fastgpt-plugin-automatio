import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import plugin from "../index";

const api = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

/** Checks input and output against the tool's own schemas, as FastGPT does. */
async function call(tool: string, input: object, signal?: AbortSignal) {
  const definition = plugin.getToolHandler(tool)!;
  const output = await definition.handler(definition.inputSchema.parse(input), {
    secrets: { apiKey: "FAKE" },
    ...(signal && { signal }),
  } as never);
  return definition.outputSchema.parse(output);
}

const sent = () =>
  api.mock.calls.map(([url, init]) => [
    String(url).replace("https://automatio.ai/api/v1", ""),
    init?.body ? JSON.parse(String(init.body)) : undefined,
  ]);

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(() => vi.unstubAllGlobals());

describe("tasks", () => {
  it("returns the answer of a task", async () => {
    api
      .mockResolvedValueOnce(json(202, { jobId: "job-1" }))
      .mockResolvedValueOnce(json(200, { status: "completed", result: "42", creditsSpent: 7 }));
    expect(await call("runTask", { goal: " Add 40 and 2. ", continueTaskId: "job-0" })).toEqual({
      taskId: "job-1",
      status: "completed",
      result: "42",
      creditsSpent: 7,
    });
    expect(sent()[0]).toEqual([
      "/agent",
      { goal: "Add 40 and 2.", conversationId: "job-0", idempotencyKey: expect.any(String) },
    ]);
  });

  it("hands back a task that runs longer than the wait, to be read later", async () => {
    api.mockImplementation(async (url) =>
      String(url).endsWith("/agent")
        ? json(202, { jobId: "job-1" })
        : json(200, { status: "running", result: null }),
    );
    const running = { taskId: "job-1", status: "running", result: "", creditsSpent: 0 };
    expect(await call("runTask", { goal: "x", waitSeconds: 0 })).toEqual(running);
    expect(await call("getTask", { taskId: "job-1" })).toEqual(running);
  });

  it("never waits longer than FastGPT lets a plugin run", () => {
    const { inputSchema } = plugin.getToolHandler("runTask")!;
    expect(inputSchema.parse({ goal: "x" })).toMatchObject({ waitSeconds: 100 });
    expect(inputSchema.safeParse({ goal: "x", waitSeconds: 101 }).success).toBe(false);
  });

  it("stops waiting when the run is cancelled", async () => {
    const run = new AbortController();
    api.mockImplementation(async (url) => {
      if (String(url).endsWith("/agent")) return json(202, { jobId: "job-1" });
      setTimeout(() => run.abort(), 10);
      return json(200, { status: "running" });
    });
    await expect(call("runTask", { goal: "x" }, run.signal)).rejects.toThrow(/abort/i);
  });
});

describe("web calls", () => {
  it("searches", async () => {
    const page = { title: "Old Town", url: "https://example.com/", description: "Walls", date: "2026" };
    api.mockResolvedValueOnce(json(200, { success: true, data: { results: [{ ...page, rank: 1 }] } }));
    expect(await call("search", { query: "Tallinn", country: "ee", language: "" })).toEqual({ results: [page] });
    expect(sent()).toEqual([["/tools/web_search", { query: "Tallinn", country: "ee" }]]);
  });

  it("reads a page", async () => {
    const data = { url: "https://example.com/", content: "# Hello" };
    api.mockResolvedValueOnce(json(200, { success: true, data }));
    expect(await call("readPage", { url: "https://example.com" })).toEqual({ title: "", content: "# Hello" });
  });

  it("gives a screenshot as a link and as a picture", async () => {
    const url = "https://example.com/shot.png";
    api.mockResolvedValueOnce(json(200, { success: true, data: { screenshotUrl: url } }));
    expect(await call("screenshot", { url: "https://example.com", device: "mobile", fullPage: true })).toEqual({
      screenshotUrl: { value: url, images: [{ type: "image_url", image_url: { url } }] },
    });
    expect(sent()[0]![1]).toEqual({ url: "https://example.com", device: "mobile", fullPage: true });
  });

  it.each(["example.com", "file:///etc/passwd"])("refuses %s before any call", async (url) => {
    await expect(call("readPage", { url })).rejects.toThrow();
    expect(api).not.toHaveBeenCalled();
  });
});

it("says why a call was refused and what fixes it, without the key", async () => {
  api.mockResolvedValueOnce(json(402, { error: "No credits left.", remedy: { action: "Add credits." } }));
  await expect(call("search", { query: "x" })).rejects.toThrow("Automatio (402): No credits left. Add credits.");
  expect(api).toHaveBeenCalledTimes(1);
});
