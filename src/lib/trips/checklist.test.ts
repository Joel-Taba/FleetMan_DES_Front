import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checklistBlockReason, checklistOpensAt, checklistVerdict, emptyAnswers, evaluateChecklist, type ChecklistAnswer } from "./checklist";

const withAnswer = (a: ChecklistAnswer) => emptyAnswers().map((x) => (x.itemCode === a.itemCode ? a : x));

describe("check-list avant départ (même règle que le backend)", () => {
  it("tous les points OK donnent OK, un défaut mineur MINOR_DEFECTS, un grave MAJOR_DEFECTS", () => {
    assert.deepEqual(evaluateChecklist(emptyAnswers()), { result: "OK" });
    assert.deepEqual(evaluateChecklist(withAnswer({ itemCode: "CABIN_CLEAN", status: "DEFECT", severity: "MINOR", comment: "Sale" })), { result: "MINOR_DEFECTS" });
    assert.deepEqual(
      evaluateChecklist(withAnswer({ itemCode: "BRAKES", status: "DEFECT", severity: "MAJOR", comment: "Molle", photoUrl: "/api/v1/files/x.jpg" })),
      { result: "MAJOR_DEFECTS" }
    );
  });

  it("refuse un point manquant, un sans objet interdit, un défaut sans commentaire ou grave sans photo", () => {
    assert.ok("error" in evaluateChecklist(emptyAnswers().slice(1)));
    assert.ok("error" in evaluateChecklist(withAnswer({ itemCode: "BRAKES", status: "NOT_APPLICABLE" })));
    assert.deepEqual(evaluateChecklist(withAnswer({ itemCode: "LOAD_SECURED", status: "NOT_APPLICABLE" })), { result: "OK" });
    assert.ok("error" in evaluateChecklist(withAnswer({ itemCode: "TYRES", status: "DEFECT", severity: "MINOR", comment: " " })));
    assert.ok("error" in evaluateChecklist(withAnswer({ itemCode: "TYRES", status: "DEFECT", severity: "MAJOR", comment: "Crevé" })));
  });

  it("effet sur le départ : manquante, autre véhicule, contournement, défaut grave et décision", () => {
    assert.deepEqual(checklistVerdict("v1", null, false), { state: "MISSING", departureAllowed: false });
    assert.deepEqual(checklistVerdict("v1", { vehicleId: "v2", result: "OK", decision: null }, false), { state: "OUTDATED", departureAllowed: false });
    assert.deepEqual(checklistVerdict("v1", null, true), { state: "WAIVED", departureAllowed: true });
    assert.deepEqual(checklistVerdict("v1", { vehicleId: "v1", result: "MAJOR_DEFECTS", decision: null }, true), { state: "MAJOR_PENDING", departureAllowed: false });
    assert.deepEqual(checklistVerdict("v1", { vehicleId: "v1", result: "MAJOR_DEFECTS", decision: "AUTHORIZED" }, false), { state: "AUTHORIZED", departureAllowed: true });
    assert.equal(checklistVerdict("v1", { vehicleId: "v1", result: "MAJOR_DEFECTS", decision: "VEHICLE_IMMOBILIZED" }, false).state, "VEHICLE_IMMOBILIZED");
    assert.equal(checklistBlockReason("OK"), null);
    assert.match(checklistBlockReason("MAJOR_PENDING") ?? "", /défaut grave/);
  });

  it("s'ouvre 12 h avant le départ prévu", () => {
    assert.equal(checklistOpensAt("2026-11-27", "08:00:00").getTime(), new Date("2026-11-26T20:00:00").getTime());
  });
});

describe("checklist by vehicle type", () => {
  it("gives each family its own points, plus the trailer's when attached", async () => {
    const { checklistItemsFor, emptyAnswers, evaluateChecklist, checklistVerdict } = await import("./checklist");
    const moto = checklistItemsFor("BIKE").map((i) => i.code);
    assert.ok(moto.includes("HELMETS") && !moto.includes("WIPERS_MIRRORS"));
    assert.ok(checklistItemsFor("BUS").some((i) => i.code === "EMERGENCY_EXITS"));
    const rig = checklistItemsFor("TRUCK", true);
    assert.ok(rig.some((i) => i.code === "COUPLING" && i.target === "TRAILER"));
    assert.deepEqual(evaluateChecklist(emptyAnswers(rig), rig), { result: "OK" });
    assert.ok("error" in evaluateChecklist(emptyAnswers(), checklistItemsFor("BIKE")));
    const c = { vehicleId: "v", trailerId: null, result: "OK" as const, decision: null };
    assert.equal(checklistVerdict("v", c, false, "t1").state, "OUTDATED");
    assert.equal(checklistVerdict("v", { ...c, trailerId: "t1" }, false, "t1").state, "OK");
  });
});
