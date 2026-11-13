import {
  createClientId,
  entityKey,
  getOfflineDb,
  isOfflineDbAvailable,
  type EntityRecord,
  type EntityType,
} from "@/lib/offline/db";

/**
 * Champs qui distinguent une entité de ce qu'on trouve sous le même préfixe d'URL : sans ce
 * contrôle, `/api/v1/vehicles/lookup/vehicle-types` (types de véhicule) ou les documents d'un
 * véhicule finissaient en cache comme des « véhicules » sans immatriculation ni statut.
 */
const SIGNATURE: Partial<Record<EntityType, (p: Record<string, unknown>) => boolean>> = {
  vehicle: (p) => "licensePlate" in p,
  driver: (p) => "licenceNumber" in p,
  trip: (p) => "tripCode" in p,
  assignment: (p) => "startDatetime" in p && "driverId" in p,
  schedule: (p) => "periodType" in p,
  fleet: (p) => "name" in p && !("licensePlate" in p) && !("licenceNumber" in p),
};

export function isEntityPayload(entityType: EntityType, payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const check = SIGNATURE[entityType];
  return !check || check(payload as Record<string, unknown>);
}

export async function upsertEntity(
  entityType: EntityType,
  id: string,
  payload: unknown,
  extras?: Pick<EntityRecord, "fleetId" | "userId">
): Promise<void> {
  if (!isOfflineDbAvailable() || !isEntityPayload(entityType, payload)) return;
  const db = getOfflineDb();
  const record: EntityRecord = {
    key: entityKey(entityType, id),
    entityType,
    id,
    payload,
    updatedAt: new Date().toISOString(),
    ...extras,
  };
  await db.entities.put(record);
}

export async function upsertEntities(
  entityType: EntityType,
  items: Array<{ id: string; payload: unknown; fleetId?: string; userId?: string }>
): Promise<void> {
  items = items.filter((item) => isEntityPayload(entityType, item.payload));
  if (!isOfflineDbAvailable() || items.length === 0) return;
  const db = getOfflineDb();
  const now = new Date().toISOString();
  await db.entities.bulkPut(
    items.map((item) => ({
      key: entityKey(entityType, item.id),
      entityType,
      id: item.id,
      payload: item.payload,
      updatedAt: now,
      fleetId: item.fleetId,
      userId: item.userId,
    }))
  );
}

/**
 * Remplace intégralement le cache d'un type d'entité par `items` : les lignes
 * déjà en base dont l'id n'apparaît plus dans `items` sont supprimées. À
 * utiliser uniquement pour une réponse qui représente TOUT l'état courant côté
 * serveur (liste racine non paginée), sinon `upsertEntities` (additif) reste
 * le bon choix — sans quoi une entité approuvée/rejetée/supprimée côté serveur
 * par une autre session reste indéfiniment visible dans ce cache local.
 */
export async function replaceEntities(
  entityType: EntityType,
  items: Array<{ id: string; payload: unknown; fleetId?: string; userId?: string }>
): Promise<void> {
  if (!isOfflineDbAvailable()) return;
  items = items.filter((item) => isEntityPayload(entityType, item.payload));
  const db = getOfflineDb();
  const now = new Date().toISOString();
  const keepIds = new Set(items.map((item) => item.id));
  const existing = await db.entities.where("entityType").equals(entityType).toArray();
  const staleKeys = existing.filter((row) => !keepIds.has(row.id)).map((row) => row.key);

  await db.transaction("rw", db.entities, async () => {
    if (staleKeys.length > 0) {
      await db.entities.bulkDelete(staleKeys);
    }
    if (items.length > 0) {
      await db.entities.bulkPut(
        items.map((item) => ({
          key: entityKey(entityType, item.id),
          entityType,
          id: item.id,
          payload: item.payload,
          updatedAt: now,
          fleetId: item.fleetId,
          userId: item.userId,
        }))
      );
    }
  });
}

export async function getEntity<T>(
  entityType: EntityType,
  id: string
): Promise<T | undefined> {
  if (!isOfflineDbAvailable()) return undefined;
  const db = getOfflineDb();
  const row = await db.entities.get(entityKey(entityType, id));
  return row && isEntityPayload(entityType, row.payload) ? (row.payload as T) : undefined;
}

export async function listEntities<T>(entityType: EntityType): Promise<T[]> {
  if (!isOfflineDbAvailable()) return [];
  const db = getOfflineDb();
  const rows = await db.entities.where("entityType").equals(entityType).toArray();
  // Purge des lignes mal typées laissées par les versions précédentes du cache.
  const invalid = rows.filter((row) => !isEntityPayload(entityType, row.payload)).map((row) => row.key);
  if (invalid.length > 0) {
    await db.entities.bulkDelete(invalid);
  }
  return rows.filter((row) => isEntityPayload(entityType, row.payload)).map((row) => row.payload as T);
}

export async function deleteEntity(entityType: EntityType, id: string): Promise<void> {
  if (!isOfflineDbAvailable()) return;
  const db = getOfflineDb();
  await db.entities.delete(entityKey(entityType, id));
}

export async function clearEntities(): Promise<void> {
  if (!isOfflineDbAvailable()) return;
  await getOfflineDb().entities.clear();
}

/** Extrait l'id d'un payload API (champ id ou userId). */
export function extractEntityId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const obj = payload as Record<string, unknown>;
  const id = obj.id ?? obj.userId;
  return typeof id === "string" ? id : undefined;
}

export function newClientEntityId(): string {
  return createClientId();
}

/** Retire l'élément provisoire d'une création hors ligne (remplacé par celui du serveur, ou abandonné). */
export async function deleteEntitiesById(id: string): Promise<void> {
  if (!isOfflineDbAvailable()) return;
  await getOfflineDb().entities.filter((row) => row.id === id).delete();
}
