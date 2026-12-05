import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { trailerFromBlueprint } from "./coupling";

describe("trailerFromBlueprint", () => {
  it("reads the trailer of a blueprint", () => {
    assert.deepEqual(trailerFromBlueprint({ trailer: { trailerId: "t1", plate: "RM-1" } }), { trailerId: "t1", plate: "RM-1" });
  });
  it("ignores a missing or malformed trailer", () => {
    assert.equal(trailerFromBlueprint(null), null);
    assert.equal(trailerFromBlueprint({}), null);
    assert.equal(trailerFromBlueprint({ trailer: { plate: "RM-1" } }), null);
    assert.deepEqual(trailerFromBlueprint({ trailer: { trailerId: "t2" } }), { trailerId: "t2", plate: "" });
  });
});
