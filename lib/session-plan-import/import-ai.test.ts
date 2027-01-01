import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { AI_CONSENT_VERSION } from "@/lib/assistant/consent";
import { requestAzureJson } from "@/lib/ai/azure";
import { AiUnavailableError } from "@/lib/ai/errors";
import { runSessionPlanAiImport } from "@/lib/session-plan-import/import-ai";
import {
  AI_CONSENT_REQUIRED_ERROR,
  AI_IMPORT_INVALID_JSON_ERROR,
  AI_IMPORT_UNAVAILABLE_ERROR,
} from "@/lib/session-plan-import/validate-ai";

describe("runSessionPlanAiImport", () => {
  const originalFetch = globalThis.fetch;
  const originalDryRun = process.env.AI_DRY_RUN;
  const originalAzureEnv = {
    endpoint: process.env.AZURE_OPENAI_ENDPOINT,
    apiKey: process.env.AZURE_OPENAI_API_KEY,
    deployment: process.env.AZURE_OPENAI_DEPLOYMENT,
    apiVersion: process.env.AZURE_OPENAI_API_VERSION,
  };

  beforeEach(() => {
    process.env.AZURE_OPENAI_ENDPOINT = "https://azure.example.test";
    process.env.AZURE_OPENAI_API_KEY = "test-key";
    process.env.AZURE_OPENAI_DEPLOYMENT = "gpt-4.1-mini";
    process.env.AZURE_OPENAI_API_VERSION = "2025-01-01-preview";
    delete process.env.AI_DRY_RUN;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalAzureEnv.endpoint === undefined) delete process.env.AZURE_OPENAI_ENDPOINT;
    else process.env.AZURE_OPENAI_ENDPOINT = originalAzureEnv.endpoint;
    if (originalAzureEnv.apiKey === undefined) delete process.env.AZURE_OPENAI_API_KEY;
    else process.env.AZURE_OPENAI_API_KEY = originalAzureEnv.apiKey;
    if (originalAzureEnv.deployment === undefined) delete process.env.AZURE_OPENAI_DEPLOYMENT;
    else process.env.AZURE_OPENAI_DEPLOYMENT = originalAzureEnv.deployment;
    if (originalAzureEnv.apiVersion === undefined) delete process.env.AZURE_OPENAI_API_VERSION;
    else process.env.AZURE_OPENAI_API_VERSION = originalAzureEnv.apiVersion;
    if (originalDryRun === undefined) delete process.env.AI_DRY_RUN;
    else process.env.AI_DRY_RUN = originalDryRun;
  });

  it("bez zgody AI nie wywołuje dostawcy (fetch = 0 razy)", async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new Error("Dostawca AI nie powinien zostać wywołany");
    };

    const result = await runSessionPlanAiImport({
      consentProfile: {
        ai_consent_decision: "declined",
        ai_consent_version: AI_CONSENT_VERSION,
        ai_consent_at: new Date().toISOString(),
      },
      input: { mode: "text", text: "Rozgrzewka 10 min" },
      requestJson: requestAzureJson,
    });

    assert.equal(fetchCalls, 0);
    assert.deepEqual(result, {
      success: false,
      error: AI_CONSENT_REQUIRED_ERROR,
    });
  });

  it("z poprawną zamockowaną odpowiedzią modelu zwraca nagłówek i bloki", async () => {
    let fetchCalls = 0;
    const modelPayload = {
      topic: "Gra na utrzymanie",
      goal: "Poprawa podania pod presją",
      gameObjective: "Utrzymanie piłki",
      gamePrinciples: "Wsparcie po podaniu",
      actions: "Podanie i otwarcie",
      sessionNumber: 4,
      playerCount: 14,
      ageGroup: "U14",
      equipmentItems: [{ name: "Pachołki", qty: 12 }],
      equipmentOther: null,
      notes: "Zmiana co 4 min",
      blocks: [
        {
          part: "wstepna",
          title: "Rondo 4v2",
          durationMin: 12,
          description: "Dwa kontakty",
          organization: "10x10 m",
          coachingPoints: "Skierowanie ciała",
          confidence: { part: "sure", title: "sure" },
        },
      ],
      unassignedText: "",
      warnings: [],
    };

    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(modelPayload) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const result = await runSessionPlanAiImport({
      consentProfile: {
        ai_consent_decision: "accepted",
        ai_consent_version: AI_CONSENT_VERSION,
        ai_consent_at: new Date().toISOString(),
      },
      input: { mode: "text", text: "Temat: Gra na utrzymanie\nRondo 4v2 12 min" },
      requestJson: requestAzureJson,
    });

    assert.equal(fetchCalls, 1);
    assert.equal(result.success, true);
    if (!result.success) return;
    assert.equal(result.data.goal, "Poprawa podania pod presją");
    assert.equal(result.data.blocks.length, 1);
    assert.equal(result.data.blocks[0]?.title, "Rondo 4v2");
    assert.equal(result.data.blocks[0]?.durationMin, 12);
  });

  it("niepoprawny JSON modelu daje czytelny błąd", async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "to nie jest poprawny json {" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const result = await runSessionPlanAiImport({
      consentProfile: {
        ai_consent_decision: "accepted",
        ai_consent_version: AI_CONSENT_VERSION,
        ai_consent_at: new Date().toISOString(),
      },
      input: { mode: "text", text: "Rozgrzewka 10 min" },
      requestJson: requestAzureJson,
    });

    assert.deepEqual(result, {
      success: false,
      error: AI_IMPORT_INVALID_JSON_ERROR,
    });
  });

  it("niedostępność dostawcy zwraca wskazówki do alternatywnego importu", async () => {
    const result = await runSessionPlanAiImport({
      consentProfile: null,
      consentRequired: false,
      input: { mode: "text", text: "Rozgrzewka 10 min" },
      requestJson: async () => {
        throw new AiUnavailableError();
      },
    });

    assert.deepEqual(result, {
      success: false,
      error: AI_IMPORT_UNAVAILABLE_ERROR,
    });
  });
});
