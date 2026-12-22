import * as checklist from "./checklist";
import * as closure from "./closure";
import * as coupling from "./coupling";
import * as crew from "./crew";
import * as geofence from "./geofence";
import * as incidents from "./incidents";
import * as landing from "./landing";
import * as launcher from "./launcher";
import * as offline from "./offline";
import * as operations from "./operations";
import * as sso from "./sso";
import * as tripExpenses from "./trip-expenses";
import * as tripRepeat from "./trip-repeat";
import * as trips from "./trips";
import * as workforce from "./workforce";

const parts = [incidents, trips, workforce, operations, landing, offline, checklist, closure, crew, tripExpenses, tripRepeat, coupling, geofence, launcher, sso];

/** Dictionnaires par domaine, séparés pour que plusieurs chantiers puissent les compléter sans conflit. */
export const EXTRA_EN: Record<string, string> = Object.assign({}, ...parts.map((p) => p.EN));
export const EXTRA_DE: Record<string, string> = Object.assign({}, ...parts.map((p) => p.DE));
export const EXTRA_ES: Record<string, string> = Object.assign({}, ...parts.map((p) => p.ES));
