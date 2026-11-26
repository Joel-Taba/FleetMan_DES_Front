import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ApiTrip } from "@/lib/api/types/manager";
import {
  blueprintFromTrip,
  blueprintSlot,
  blueprintToCreateBody,
  cleanTemplateName,
  dayCodeOf,
  expandRepeatDates,
  isUpcomingSeriesTrip,
  RepeatRuleError,
} from "./repeat";

const trip: ApiTrip = {
  id: "t1",
  vehicleId: "v1",
  driverId: "d1",
  fleetId: "f1",
  status: "COMPLETED",
  startDate: "2026-11-02",
  startTime: "08:00:00",
  scheduledReturnDatetime: "2026-11-02T14:30:00",
  endDate: "2026-11-02",
  endTime: "15:00:00",
  distanceKm: 210,
  durationMinutes: 420,
  departureKmIndex: 87200,
  departureFuelIndex: 60,
  returnKmIndex: 87410,
  departureLocation: "Dépôt Mvan",
  missionObject: "Livraison hebdomadaire",
  stops: [
    { id: "s1", tripId: "t1", sequence: 1, stopType: "DELIVERY", location: "Marché Mokolo", contactName: "M. Abena", instructions: "Quai 3", plannedArrival: "2026-11-02T09:15:00", status: "COMPLETED", proofUrl: "/p.png" },
    { id: "s2", tripId: "t1", sequence: 2, stopType: "PICKUP", location: "Gare Mvan", status: "FAILED" },
  ],
  details: [
    { id: "l1", itemType: "CARGO", description: "Riz", quantity: 40, deliveredQuantity: 38, stopId: "s1" },
    { id: "l2", itemType: "PASSENGER", description: "Passagers", quantity: 3, stopId: "s2" },
  ],
};

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof RepeatRuleError ? e.code : "other";
  }
  return null;
};

describe("trame d'un trajet (même règle que le backend)", () => {
  it("garde le plan, jamais les relevés ni l'exécution", () => {
    const bp = blueprintFromTrip(trip);
    assert.equal(bp.durationMinutes, 390);
    assert.equal(bp.stops[0].offsetMinutes, 75);
    assert.equal(bp.stops[1].offsetMinutes, null);
    assert.deepEqual(bp.details.map((d) => d.stopIndex), [0, 1]);
    assert.ok(!("departureKmIndex" in bp));
    assert.ok(!JSON.stringify(bp).includes("p.png"));
  });

  it("décale créneau et heures prévues à la nouvelle date", () => {
    const bp = blueprintFromTrip(trip);
    assert.deepEqual(blueprintSlot(bp, "2026-12-07", "06:30"), { start: "2026-12-07T06:30:00", end: "2026-12-07T13:00:00" });
    const body = blueprintToCreateBody(bp, "2026-12-07", "06:30", "f1");
    assert.equal(body.stops[0].plannedArrival, "2026-12-07T07:45:00");
    assert.equal(body.stops[1].plannedArrival, undefined);
    assert.equal(body.destinationLocation, "Gare Mvan");
    assert.equal(body.details[0].departureQuantity, 40);
    assert.ok(!("departureKmIndex" in body));
  });

  it("créneau qui passe minuit", () => {
    const bp = blueprintFromTrip({ ...trip, startTime: "22:00:00", scheduledReturnDatetime: "2026-11-03T02:00:00" });
    assert.equal(blueprintSlot(bp, "2026-12-31").end, "2027-01-01T02:00:00");
  });
});

describe("dates d'une répétition", () => {
  it("jours de la semaine", () => {
    assert.equal(dayCodeOf("2026-11-30"), "MONDAY");
    assert.deepEqual(
      expandRepeatDates({ rule: "DAYS_OF_WEEK", daysOfWeek: ["TUESDAY", "THURSDAY"], from: "2026-11-30", until: "2026-12-13" }),
      ["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"]
    );
    assert.equal(expandRepeatDates({ rule: "WEEKDAYS", from: "2026-11-30", until: "2026-12-06" }).length, 5);
  });

  it("liste triée sans doublon", () => {
    assert.deepEqual(expandRepeatDates({ dates: ["2026-12-03", "2026-12-01", "2026-12-03"] }), ["2026-12-01", "2026-12-03"]);
  });

  it("limites : 31 dates, 92 jours, liste ou règle", () => {
    assert.equal(expandRepeatDates({ rule: "DAILY", from: "2026-12-01", until: "2026-12-31" }).length, 31);
    assert.equal(code(() => expandRepeatDates({ rule: "DAILY", from: "2026-12-01", until: "2027-01-01" })), "REC_806");
    assert.equal(code(() => expandRepeatDates({ dates: ["2026-12-01", "2027-03-15"] })), "REC_807");
    assert.equal(code(() => expandRepeatDates({})), "REC_805");
    assert.equal(code(() => expandRepeatDates({ dates: ["2026-12-01"], rule: "DAILY", from: "2026-12-01", until: "2026-12-02" })), "REC_805");
  });
});

describe("modèles et séries", () => {
  it("nom nettoyé", () => {
    assert.equal(cleanTemplateName("  Tournée   du lundi "), "Tournée du lundi");
    assert.equal(cleanTemplateName("   "), null);
    assert.equal(cleanTemplateName("x".repeat(81)), null);
  });
  it("à venir = planifié et pas commencé", () => {
    const now = "2026-11-26T10:00:00";
    assert.equal(isUpcomingSeriesTrip({ id: "a", status: "SCHEDULED", startDate: "2026-11-26", startTime: "11:00:00" }, now), true);
    assert.equal(isUpcomingSeriesTrip({ id: "b", status: "SCHEDULED", startDate: "2026-11-26", startTime: "09:00:00" }, now), false);
    assert.equal(isUpcomingSeriesTrip({ id: "c", status: "DEPARTED", startDate: "2026-11-27", startTime: "09:00:00" }, now), false);
  });
});
