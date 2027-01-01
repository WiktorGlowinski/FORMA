import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dispatchAiJson } from "@/lib/ai/provider-dispatch";
import type { RequestAiJsonOptions } from "@/lib/ai/types";

const requestOptions: RequestAiJsonOptions = {
  systemInstruction: "test",
  contents: [],
};

describe("dispatchAiJson", () => {
  it("wywołuje wyłącznie Azure, gdy dostawca to azure", async () => {
    let azureCalls = 0;
    let geminiCalls = 0;
    const azure = async () => {
      azureCalls += 1;
      return "azure";
    };
    const gemini = async () => {
      geminiCalls += 1;
      return "gemini";
    };

    assert.equal(
      await dispatchAiJson("azure", requestOptions, azure, gemini, false),
      "azure"
    );
    assert.equal(azureCalls, 1);
    assert.equal(geminiCalls, 0);
  });

  it("dry-run zwraca fixture bez wywoływania dostawcy", async () => {
    let providerCalls = 0;
    const provider = async () => {
      providerCalls += 1;
      return "provider";
    };

    assert.equal(
      await dispatchAiJson(
        "azure",
        { ...requestOptions, dryRunJson: "{\"reply\":\"fixture\"}" },
        provider,
        provider,
        true
      ),
      "{\"reply\":\"fixture\"}"
    );
    assert.equal(providerCalls, 0);
  });
});
