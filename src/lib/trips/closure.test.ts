import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCorrections,
  correctionFormOf,
  ratePer100,
  retainedValues,
  returnDistance,
  returnFuelConsumed,
  type ReturnDeclaration,
} from "./closure";

const declaration: ReturnDeclaration = {
  id: "d1",
  tripId: "t1",
  version: 1,
  declaredBy: "u1",
  declaredAt: "2026-11-26T18:05:00",
  returnedAt: "2026-11-26T18:00:00",
  returnLocation: "Dépôt",
  returnLat: null,
  returnLng: null,
  returnKmIndex: 1100,
  returnFuelIndex: 30,
  dashboardPhotoUrl: "/api/v1/files/dash.jpg",
  notes: null,
  detailReturns: [],
  computedDistanceKm: 100,
  computedFuelConsumed: 10,
  gpsDistanceKm: null,
  signals: [],
  status: "PENDING",
  reviewedBy: null,
  reviewedAt: null,
  reviewReason: null,
  correctedValues: null,
};

describe("clôture du trajet en deux temps (mêmes règles que le backend)", () => {
  it("calcule distance, consommation et L/100 km", () => {
    assert.equal(returnDistance(1100, 1000), 100);
    assert.equal(returnDistance(null, 1000), null);
    assert.equal(returnFuelConsumed(40, 20, 30), 30);
    assert.equal(returnFuelConsumed(40, 0, 50), null);
    assert.equal(ratePer100(80, 10), 12.5);
    assert.equal(ratePer100(5, 10), null);
  });

  it("n'envoie que les valeurs corrigées", () => {
    const form = correctionFormOf(declaration);
    assert.deepEqual(buildCorrections(form, declaration, 1000, 80), { corrections: null });
    const lower = buildCorrections({ ...form, returnKmIndex: "1080" }, declaration, 1000, 80);
    assert.deepEqual(lower, { corrections: { returnKmIndex: 1080 } });
    const later = buildCorrections({ ...form, returnTime: "19:30" }, declaration, 1000, 80);
    assert.deepEqual(later.corrections, { returnedAt: "2026-11-26T19:30:00" });
  });

  it("refuse un index sous le départ ou au-delà du réservoir", () => {
    const form = correctionFormOf(declaration);
    assert.ok(buildCorrections({ ...form, returnKmIndex: "990" }, declaration, 1000, 80).error);
    assert.ok(buildCorrections({ ...form, returnFuelIndex: "90" }, declaration, 1000, 80).error);
    assert.ok(buildCorrections({ ...form, returnKmIndex: "abc" }, declaration, 1000, 80).error);
  });

  it("garde les valeurs déclarées et retient les corrigées", () => {
    const corrected = {
      ...declaration,
      status: "CORRECTED" as const,
      correctedValues: {
        returnedAt: declaration.returnedAt,
        returnLocation: "Dépôt",
        returnKmIndex: 1080,
        returnFuelIndex: 30,
        computedDistanceKm: 80,
        computedFuelConsumed: 10,
        detailReturns: [],
      },
    };
    assert.equal(retainedValues(corrected).returnKmIndex, 1080);
    assert.equal(retainedValues(declaration).returnKmIndex, 1100);
    assert.equal(corrected.returnKmIndex, 1100);
  });
});
