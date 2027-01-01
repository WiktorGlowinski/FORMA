import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { AiUnavailableError } from "@/lib/ai/errors";
import { requestAzureJson } from "@/lib/ai/azure";

const ENV_KEYS = [
  "AZURE_OPENAI_ENDPOINT",
  "AZURE_OPENAI_API_KEY",
  "AZURE_OPENAI_DEPLOYMENT",
  "AZURE_OPENAI_API_VERSION",
] as const;

describe("requestAzureJson", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));

  beforeEach(() => {
    process.env.AZURE_OPENAI_ENDPOINT = "https://azure.example.test/";
    process.env.AZURE_OPENAI_API_KEY = "test-key";
    process.env.AZURE_OPENAI_DEPLOYMENT = "gpt-4.1-mini";
    process.env.AZURE_OPENAI_API_VERSION = "2025-01-01-preview";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const key of ENV_KEYS) {
      const value = originalEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("mapuje role, instrukcję systemową, tekst i obraz na format Azure", async () => {
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    globalThis.fetch = async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "{\"reply\":\"ok\"}" } }] }),
        { status: 200 }
      );
    };

    const result = await requestAzureJson({
      systemInstruction: "instrukcja",
      contents: [
        { role: "user", parts: [{ text: "wiadomość" }] },
        { role: "model", parts: [{ text: "odpowiedź" }] },
        {
          role: "user",
          parts: [{ inlineData: { mimeType: "image/png", data: "aGVsbG8=" } }],
        },
      ],
      temperature: 0.25,
      maxOutputTokens: 512,
    });

    assert.equal(result, "{\"reply\":\"ok\"}");
    assert.equal(
      requestUrl,
      "https://azure.example.test/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2025-01-01-preview"
    );
    assert.equal(new Headers(requestInit?.headers).get("api-key"), "test-key");

    const payload: unknown = JSON.parse(String(requestInit?.body));
    assert.deepEqual(payload, {
      messages: [
        { role: "system", content: "instrukcja" },
        { role: "user", content: [{ type: "text", text: "wiadomość" }] },
        { role: "assistant", content: [{ type: "text", text: "odpowiedź" }] },
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: "data:image/png;base64,aGVsbG8=" },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.25,
      max_tokens: 512,
    });
  });

  it("zamienia odpowiedź 429 na AiUnavailableError", async () => {
    globalThis.fetch = async () => new Response("limit", { status: 429 });
    await assert.rejects(
      requestAzureJson({ systemInstruction: "test", contents: [] }),
      AiUnavailableError
    );
  });

  it("zamienia timeout transportu na AiUnavailableError", async () => {
    globalThis.fetch = async () => {
      const error = new Error("request timeout");
      error.name = "TimeoutError";
      throw error;
    };

    await assert.rejects(
      requestAzureJson({ systemInstruction: "test", contents: [] }),
      AiUnavailableError
    );
  });

  it("rozpoznaje wyłączoną subskrypcję jako niedostępność", async () => {
    globalThis.fetch = async () =>
      new Response("The subscription is disabled.", { status: 403 });

    await assert.rejects(
      requestAzureJson({ systemInstruction: "test", contents: [] }),
      AiUnavailableError
    );
  });
});
