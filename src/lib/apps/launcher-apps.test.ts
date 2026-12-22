import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isDevHost, launcherHref } from "./launcher-apps";

const ORG = "11111111-1111-4111-8111-111111111111";
const AG = "22222222-2222-4222-8222-222222222222";

describe("launcher-apps", () => {
  it("détecte le dev (local, 127.*, dev.*, *-dev.*)", () => {
    for (const h of ["localhost", "127.0.0.1", "dev.yowyob.com", "fleetman-dev.yowyob.com"]) assert.equal(isDevHost(h), true, h);
    for (const h of ["fleetman.yowyob.com", "yowyob.com", "devices.yowyob.com"]) assert.equal(isDevHost(h), false, h);
  });

  it("production : route de départ avec entreprise et flotte", () => {
    const href = launcherHref({ url: "https://stockman.yowyob.com", sso: true }, { organizationId: ORG, agencyId: AG }, "fleetman.yowyob.com");
    assert.equal(href, `https://stockman.yowyob.com/api/auth/sso/start?organization_id=${ORG}&agency_id=${AG}`);
  });

  it("dev : hôte réécrit en <app>-dev, sans agence pour un jeton d'entreprise", () => {
    const href = launcherHref({ url: "https://fabric.yowyob.com", sso: true }, { organizationId: ORG, agencyId: null }, "localhost");
    assert.equal(href, `https://fabric-dev.yowyob.com/api/auth/sso/start?organization_id=${ORG}`);
  });

  it("lien direct : pas de route de départ ni de contexte", () => {
    assert.equal(launcherHref({ url: "https://auth.yowyob.com", sso: false }, { organizationId: ORG }, "fleetman.yowyob.com"), "https://auth.yowyob.com/");
    assert.equal(launcherHref({ url: "https://auth.yowyob.com", sso: false }, { organizationId: ORG }, "fleetman-dev.yowyob.com"), "https://auth-dev.yowyob.com/");
  });
});
