let loading: Promise<Set<string>> | null = null

/**
 * The word list is large (about 110,000 words), so it is fetched on demand as its own file, once, and kept.
 * Safe to call early, such as from the lobby, so it is ready when the game starts.
 */
export function loadDictionary(): Promise<Set<string>> {
  loading ??= import('./dictionary.txt?raw')
    .then((module) => new Set(module.default.split('\n')))
    .catch((error) => {
      loading = null
      throw error
    })
  return loading
}
