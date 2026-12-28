import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  type CatalogMatchResult,
  type CompactCatalogExercise,
  type ExerciseCatalogPayload,
  matchCatalogExercise,
  suggestCatalogVariants,
} from '../models';

const DEFAULT_MEDIA_BASE =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';
const MEDIA_CACHE_NAME = 'fittracker-exercise-media-v1';

@Injectable({
  providedIn: 'root',
})
export class ExerciseCatalogService {
  readonly exercises = signal<CompactCatalogExercise[]>([]);
  readonly isLoaded = signal(false);
  readonly isLoading = signal(false);
  readonly loadError = signal<string | null>(null);

  private mediaBaseUrl =
    (environment as { exerciseMediaBaseUrl?: string }).exerciseMediaBaseUrl ??
    DEFAULT_MEDIA_BASE;
  private inFlightPromise: Promise<CompactCatalogExercise[]> | null = null;
  private byIdMap = new Map<string, CompactCatalogExercise>();
  private objectUrlCache = new Map<string, string>();

  async ensureLoaded(): Promise<CompactCatalogExercise[]> {
    if (this.isLoaded()) {
      return this.exercises();
    }
    if (this.inFlightPromise) {
      return this.inFlightPromise;
    }

    this.isLoading.set(true);
    this.loadError.set(null);

    this.inFlightPromise = (async () => {
      try {
        const baseUri =
          typeof document !== 'undefined' && document.baseURI
            ? document.baseURI
            : 'http://localhost/';
        const url = new URL('data/exercise-catalog.json', baseUri).toString();
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const payload = (await res.json()) as ExerciseCatalogPayload;
        const list = Array.isArray(payload.exercises) ? payload.exercises : [];
        if (payload.mediaBase) {
          const override = (environment as { exerciseMediaBaseUrl?: string })
            .exerciseMediaBaseUrl;
          this.mediaBaseUrl = override ?? payload.mediaBase;
        }
        this.applyCatalog(list);
        return list;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Errore nel caricamento del catalogo esercizi.';
        this.loadError.set(message);
        return [];
      } finally {
        this.isLoading.set(false);
        this.inFlightPromise = null;
      }
    })();

    return this.inFlightPromise;
  }

  /** Helper for unit tests to populate the catalog synchronously without fetch(). */
  setCatalogForTesting(
    entries: CompactCatalogExercise[],
    mediaBase?: string
  ): void {
    if (mediaBase) {
      this.mediaBaseUrl = mediaBase;
    }
    this.applyCatalog(entries);
    this.isLoading.set(false);
    this.loadError.set(null);
  }

  getById(id: string | null | undefined): CompactCatalogExercise | null {
    if (!id) {
      return null;
    }
    return this.byIdMap.get(id) ?? null;
  }

  matchByName(name: string | null | undefined): CatalogMatchResult | null {
    if (!name || !this.isLoaded()) {
      return null;
    }
    return matchCatalogExercise(name, this.exercises());
  }

  suggestVariantsFor(
    entryOrName: CompactCatalogExercise | string,
    limit = 5
  ): CompactCatalogExercise[] {
    if (!this.isLoaded()) {
      return [];
    }
    const base =
      typeof entryOrName === 'string'
        ? this.matchByName(entryOrName)?.exercise ?? null
        : entryOrName;
    if (!base) {
      return [];
    }
    return suggestCatalogVariants(base, this.exercises(), limit);
  }

  getThumbnailUrl(entry: CompactCatalogExercise): string {
    if (!entry.i) {
      return '';
    }
    return `${this.normalizedMediaBase()}images/${entry.i}`;
  }

  getGifUrl(entry: CompactCatalogExercise): string {
    if (!entry.m) {
      return '';
    }
    return `${this.normalizedMediaBase()}videos/${entry.m}`;
  }

  /**
   * Loads an exercise image/GIF via CacheStorage so previously viewed media
   * remains available offline in the gym. Falls back cleanly to the raw URL.
   */
  async resolveCachedMediaUrl(rawUrl: string): Promise<string> {
    if (!rawUrl) {
      return '';
    }
    const existingObjUrl = this.objectUrlCache.get(rawUrl);
    if (existingObjUrl) {
      return existingObjUrl;
    }
    if (
      typeof caches === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return rawUrl;
    }

    try {
      const cache = await caches.open(MEDIA_CACHE_NAME);
      let response = await cache.match(rawUrl);
      if (!response) {
        const fetched = await fetch(rawUrl, { mode: 'cors' });
        if (!fetched.ok) {
          return rawUrl;
        }
        await cache.put(rawUrl, fetched.clone());
        response = fetched;
      }
      const blob = await response.blob();
      const objUrl = URL.createObjectURL(blob);
      this.objectUrlCache.set(rawUrl, objUrl);
      return objUrl;
    } catch {
      return rawUrl;
    }
  }

  private applyCatalog(entries: CompactCatalogExercise[]): void {
    this.exercises.set(entries);
    this.byIdMap = new Map(entries.map((e) => [e.id, e]));
    this.isLoaded.set(true);
  }

  private normalizedMediaBase(): string {
    return this.mediaBaseUrl.endsWith('/')
      ? this.mediaBaseUrl
      : `${this.mediaBaseUrl}/`;
  }
}
