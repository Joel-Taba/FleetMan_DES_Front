import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import {
  canEditCrew,
  crewFromBlueprint,
  crewJoinError,
  crewShortLabel,
  isValidExternalPhone,
  normalizeExternalName,
  passengerCount,
  removalRule,
  seatsError,
  type TripCrewMember,
} from "./crew";

const member = (role: "CO_DRIVER" | "ASSISTANT", driverId: string | null, removedAt: string | null = null): TripCrewMember => ({
  id: Math.random().toString(36),
  tripId: "t1",
  role,
  driverId,
  fullName: driverId ? `Chauffeur ${driverId}` : "Externe",
  phone: "699000000",
  removedAt,
});

describe("équipage du trajet (mêmes règles que le backend)", () => {
  it("le second chauffeur est un chauffeur de la flotte, un seul par trajet", () => {
    assert.match(crewJoinError([], "CO_DRIVER", null, "p") ?? "", /chauffeur de la flotte/);
    assert.match(crewJoinError([member("CO_DRIVER", "d1")], "CO_DRIVER", "d2", "p") ?? "", /déjà un second chauffeur/);
    assert.equal(crewJoinError([member("CO_DRIVER", "d1")], "ASSISTANT", "d2", "p"), null);
  });

  it("au plus 3 équipiers, les retirés ne comptent pas", () => {
    const full = [member("ASSISTANT", null), member("ASSISTANT", null), member("ASSISTANT", "d3")];
    assert.match(crewJoinError(full, "ASSISTANT", null, "p") ?? "", /complet/);
    const withRemoved = [full[0], full[1], member("ASSISTANT", "d3", "2026-11-26T10:00:00")];
    assert.equal(crewJoinError(withRemoved, "ASSISTANT", null, "p"), null);
  });

  it("une même personne une seule fois, jamais le chauffeur principal", () => {
    assert.match(crewJoinError([member("ASSISTANT", "d1")], "CO_DRIVER", "d1", "p") ?? "", /déjà partie/);
    assert.match(crewJoinError([], "ASSISTANT", "p", "p") ?? "", /déjà partie/);
  });

  it("personne externe : nom et téléphone valides", () => {
    assert.equal(normalizeExternalName("  Paul   Mbarga "), "Paul Mbarga");
    assert.equal(normalizeExternalName(" "), null);
    assert.equal(isValidExternalPhone("+237 699 11 22 33"), true);
    assert.equal(isValidExternalPhone("12345"), false);
    assert.equal(isValidExternalPhone("abc"), false);
  });

  it("places : chauffeur + équipiers + passagers", () => {
    assert.equal(seatsError(6, 2, 3), null);
    assert.match(seatsError(5, 2, 3) ?? "", /6 personnes à bord pour 5 places/);
    assert.equal(seatsError(null, 3, 50), null);
    assert.equal(passengerCount([{ itemType: "PASSENGER", quantity: 2 }, { itemType: "CARGO", quantity: 9 }, { itemType: "PASSENGER", quantity: 1, departureQuantity: 3 }]), 5);
  });

  it("modifiable avant le départ, retrait motivé pendant le trajet", () => {
    assert.equal(canEditCrew("SCHEDULED"), true);
    assert.equal(canEditCrew("DEPARTED"), false);
    assert.equal(removalRule("SCHEDULED"), "free");
    assert.equal(removalRule("ARRIVED"), "reason");
    assert.equal(removalRule("COMPLETED"), "closed");
    assert.equal(removalRule("RETURN_DECLARED"), "closed");
  });

  it("libellé court pour la liste", () => {
    assert.equal(crewShortLabel([]), null);
    assert.equal(crewShortLabel([member("CO_DRIVER", "d1"), member("ASSISTANT", null)]), "+ Chauffeur d1 (2e chauffeur), 1 assistant");
  });
});

test("crewFromBlueprint : reprend l'équipage d'une trame et ignore les entrées invalides", () => {
  const drafts = crewFromBlueprint({
    crew: [
      { role: "CO_DRIVER", driverId: "d1", fullName: "Paul Co", phone: null },
      { role: "ASSISTANT", driverId: null, fullName: "Aide Externe", phone: "+237 600000000" },
      { role: "ASSISTANT", driverId: null, fullName: "Sans téléphone", phone: null },
      { role: "CO_DRIVER", driverId: null, fullName: "Co sans id" },
      "n'importe quoi",
    ],
  });
  assert.deepEqual(drafts, [
    { role: "CO_DRIVER", driverId: "d1", fullName: "Paul Co", phone: null },
    { role: "ASSISTANT", driverId: null, fullName: "Aide Externe", phone: "+237 600000000" },
  ]);
  assert.deepEqual(crewFromBlueprint(undefined), []);
  assert.deepEqual(crewFromBlueprint({ crew: "x" }), []);
});
