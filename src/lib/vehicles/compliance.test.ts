import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { setCurrentLang } from "../i18n-messages";
import { vehicleCompliance, vehicleComplianceError } from "./compliance";
import { overlappingAbsence } from "../drivers/status";
import { validateVehicleCreate } from "../offline/validators/vehicle";

const docs = [
  { docType: "INSURANCE", expiryDate: "2027-01-01" },
  { docType: "TECHNICAL_CONTROL", expiryDate: "2026-11-20" },
  { docType: "REGISTRATION", expiryDate: null },
];

describe("conformité véhicule (miroir de VehicleComplianceRules)", () => {
  afterEach(() => setCurrentLang("en"));

  it("véhicule en règle, visite technique bientôt échue signalée", () => {
    assert.equal(vehicleComplianceError(docs, "2026-11-02"), null);
    assert.equal(vehicleCompliance(docs, "2026-11-02")[1].state, "EXPIRING");
  });

  it("refuse une pièce absente ou expirée à la fin du créneau", () => {
    setCurrentLang("fr");
    assert.match(vehicleComplianceError(docs.slice(1), "2026-11-02") ?? "", /assurance absente/);
    assert.match(vehicleComplianceError(docs, "2026-11-25") ?? "", /visite technique expirée le 2026-11-20/);
  });
});

describe("absences datées", () => {
  const leave = { type: "LEAVE", startDate: "2026-11-02", endDate: "2026-11-06", cancelledAt: null };
  it("chevauchement sur les jours du créneau, retour automatique après la fin", () => {
    assert.equal(overlappingAbsence([leave], "2026-11-06"), leave);
    assert.equal(overlappingAbsence([leave], "2026-11-07"), null);
    assert.equal(overlappingAbsence([leave], "2026-10-30", "2026-11-02"), leave);
  });
  it("suspension sans fin et absence annulée", () => {
    assert.ok(overlappingAbsence([{ type: "SUSPENSION", startDate: "2026-11-01", endDate: null }], "2030-01-01"));
    assert.equal(overlappingAbsence([{ ...leave, cancelledAt: "2026-10-30T10:00:00" }], "2026-11-03"), null);
  });
});

describe("création de véhicule", () => {
  const base = { fleetId: "f1", vehicleTypeId: "vt", licensePlate: "LT-892-CE", brand: "Toyota", model: "Hilux", fuelType: "DIESEL" };
  it("type et réservoir obligatoires pour un véhicule thermique", () => {
    assert.equal(validateVehicleCreate({ ...base, vehicleTypeId: "" }).ok, false);
    assert.equal(validateVehicleCreate({ ...base }).ok, false);
    assert.equal(validateVehicleCreate({ ...base, tankCapacity: 80 }).ok, true);
  });
  it("une remorque n'a ni carburant ni réservoir", () => {
    assert.equal(validateVehicleCreate({ ...base, fuelType: null }, "TRAILER").ok, true);
  });
});
