import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, durationHours, formatHours, seriesDates, shiftBounds } from "./planning-utils";

test("un poste de jour reste sur la même date", () => {
  assert.deepEqual(shiftBounds("2026-11-03", "08:00", "17:00"), {
    start: "2026-11-03T08:00:00",
    end: "2026-11-03T17:00:00",
    overnight: false,
  });
});

test("une fin inférieure au début désigne un poste de nuit qui finit le lendemain", () => {
  const b = shiftBounds("2026-11-30", "22:00", "06:00");
  assert.equal(b.end, "2026-12-01T06:00:00");
  assert.equal(b.overnight, true);
  assert.equal(durationHours("22:00", "06:00"), 8);
});

test("la série ne garde que les jours de la semaine cochés", () => {
  // Du lundi 2 au dimanche 8 novembre 2026, lundi à vendredi.
  assert.deepEqual(seriesDates("2026-11-02", "2026-11-08", [1, 2, 3, 4, 5]), [
    "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06",
  ]);
  assert.deepEqual(seriesDates("2026-11-08", "2026-11-02", [1]), []);
});

test("addDays et formatHours", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(formatHours(7.5), "7,5 h");
});
