import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUuid } from "./uuid";

describe("isUuid", () => {
  it("akceptuje UUID niezależnie od wersji", () => {
    assert.equal(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
    assert.equal(isUuid("018f0f72-9b58-7cc2-98c4-dc0c0c07398f"), true);
    assert.equal(isUuid("22222222-0000-0000-0000-000000000001"), true);
  });

  it("odrzuca niekompletne i niepoprawne identyfikatory", () => {
    assert.equal(isUuid(""), false);
    assert.equal(isUuid("550e8400-e29b-41d4-a716-44665544000"), false);
    assert.equal(isUuid("550e8400e29b41d4a716446655440000"), false);
    assert.equal(isUuid("550e8400-e29b-41d4-a716-44665544000g"), false);
  });
});
