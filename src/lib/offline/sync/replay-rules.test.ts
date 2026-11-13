import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MutationRecord } from "@/lib/offline/db/types";
import {
  classifyReplayResult,
  remapMutation,
  splitIntoBatches,
} from "./replay-rules";

function mutation(partial: Partial<MutationRecord>): MutationRecord {
  return {
    clientMutationId: partial.clientMutationId ?? "m",
    role: "FLEET_MANAGER",
    method: "POST",
    path: "/api/v1/trips",
    status: "PENDING",
    retryCount: 0,
    createdAt: "2026-11-13T10:00:00.000Z",
    ...partial,
  };
}

describe("classifyReplayResult", () => {
  it("treats an executed or already executed action as synced", () => {
    assert.deepEqual(classifyReplayResult({ clientMutationId: "a", status: "OK", httpStatus: 201 }), { kind: "synced" });
    assert.deepEqual(classifyReplayResult({ clientMutationId: "a", status: "DUPLICATE", httpStatus: 200 }), { kind: "synced" });
  });

  it("keeps a stored 409 replayed as DUPLICATE as a conflict, not as synced", () => {
    const outcome = classifyReplayResult({
      clientMutationId: "a",
      status: "DUPLICATE",
      httpStatus: 409,
      responseBody: { detail: "Le véhicule est déjà affecté." },
    });
    assert.deepEqual(outcome, { kind: "conflict", message: "Le véhicule est déjà affecté." });
  });

  it("fails business and validation errors at once with the server message", () => {
    assert.deepEqual(
      classifyReplayResult({ clientMutationId: "a", status: "ERROR", httpStatus: 400, errorMessage: "Le titre est obligatoire." }),
      { kind: "failed", message: "Le titre est obligatoire." }
    );
    assert.equal(classifyReplayResult({ clientMutationId: "a", status: "ERROR", httpStatus: 422 }).kind, "failed");
    assert.equal(classifyReplayResult({ clientMutationId: "a", status: "ERROR", httpStatus: 404 }).kind, "failed");
  });

  it("retries transient failures", () => {
    for (const httpStatus of [500, 502, 503, 401, 429, undefined]) {
      assert.equal(classifyReplayResult({ clientMutationId: "a", status: "ERROR", httpStatus }).kind, "retry");
    }
  });
});

describe("remapMutation", () => {
  it("replaces provisional ids in the path and the body", () => {
    const remapped = remapMutation(
      mutation({ path: "/api/v1/trips/tmp-1/start", body: { tripId: "tmp-1", stops: ["tmp-1"] } }),
      new Map([["tmp-1", "srv-9"]])
    );
    assert.equal(remapped.path, "/api/v1/trips/srv-9/start");
    assert.deepEqual(remapped.body, { tripId: "srv-9", stops: ["srv-9"] });
  });
});

describe("splitIntoBatches", () => {
  it("sends an action on an offline creation after the creation itself", () => {
    const create = mutation({ clientMutationId: "c", clientEntityId: "tmp-1", createsEntity: true });
    const other = mutation({ clientMutationId: "o", path: "/api/v1/schedules" });
    const start = mutation({ clientMutationId: "s", path: "/api/v1/trips/tmp-1/start", clientEntityId: "tmp-1" });
    const batches = splitIntoBatches([create, other, start], new Set(["tmp-1"]));
    assert.deepEqual(batches.map((b) => b.map((m) => m.clientMutationId)), [["c", "o"], ["s"]]);
  });

  it("keeps a single batch when nothing depends on a pending creation", () => {
    const a = mutation({ clientMutationId: "a" });
    const b = mutation({ clientMutationId: "b", path: "/api/v1/schedules" });
    assert.equal(splitIntoBatches([a, b], new Set()).length, 1);
  });
});
