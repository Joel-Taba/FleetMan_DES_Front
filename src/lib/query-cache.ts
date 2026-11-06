/**
 * Cache mémoire des lectures (le temps de la session de l'onglet) : une page déjà visitée
 * s'affiche aussitôt avec ses dernières données, puis se met à jour en arrière-plan.
 * Les clés portent l'identifiant de l'utilisateur, et le cache est vidé à la déconnexion.
 */
const cache = new Map<string, { data: unknown; at: number }>();
const MAX_ENTRIES = 300;

export function readQueryCache<T>(key: string): T | undefined {
  return cache.get(key)?.data as T | undefined;
}

export function writeQueryCache(key: string, data: unknown) {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.delete(key);
  cache.set(key, { data, at: Date.now() });
}

export function clearQueryCache() {
  cache.clear();
}
