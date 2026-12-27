import { Router } from 'express';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/requireAuth.js';
import type { IUserStore } from '../models/User.js';
import {
  computeCategorySummary,
  getOrbitalFeed,
  propagateSatelliteAtTime,
} from '../services/orbitalService.js';

export interface SpacecraftPhotoResult {
  available: boolean;
  imageUrl: string | null;
  title: string | null;
  nasaId: string | null;
  center: string | null;
  source: string;
  classification: 'REAL_PUBLIC_DATA' | 'UNAVAILABLE_DATA';
  reason?: string;
}

const KNOWN_MISSION_NASA_IDS: Record<number, string> = {
  25544: 's132e012209',
  20580: 's125e012033',
};

const KNOWN_MISSION_PHOTO_QUERIES: Record<number, string> = {
  25544: 'International Space Station STS-132 flyaround',
  20580: 'Hubble Space Telescope STS-125',
  25994: 'Terra spacecraft NASA',
  27424: 'Aqua spacecraft NASA',
  33591: 'NOAA-19 satellite',
  39084: 'Landsat 8 LDCM spacecraft',
  40697: 'Sentinel-2 spacecraft',
  42063: 'Sentinel-2B spacecraft',
  43013: 'JPSS-1 NOAA-20 spacecraft',
  48274: 'Tiangong space station',
};

const photoCache = new Map<string, { expiresAt: number; result: SpacecraftPhotoResult }>();
const PHOTO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function buildSpacecraftPhotoQuery(noradId: number, rawName: string): string {
  if (KNOWN_MISSION_PHOTO_QUERIES[noradId]) {
    return KNOWN_MISSION_PHOTO_QUERIES[noradId];
  }
  const clean = rawName
    .replace(/\[.*?\]/g, '')
    .replace(/\(.*?\)/g, '')
    .trim();
  return `${clean} satellite spacecraft`;
}

export function createOrbitalRouter(userStore: IUserStore): Router {
  const router = Router();
  const requireAuth = createRequireAuth(userStore);

  router.get('/catalog', requireAuth, async (req, res) => {
    const refresh = req.query.refresh === 'true';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const objectType =
      typeof req.query.objectType === 'string' ? req.query.objectType.trim() : '';

    const feed = await getOrbitalFeed(refresh);

    const filtered = feed.satellites.filter((sat) => {
      if (
        q &&
        !sat.name.toLowerCase().includes(q) &&
        !String(sat.noradId).includes(q) &&
        !sat.intlDesignator.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (category && category !== 'ALL' && sat.category !== category) {
        return false;
      }
      if (objectType && objectType !== 'ALL' && sat.objectType !== objectType) {
        return false;
      }
      return true;
    });

    res.json({
      ...feed,
      satellites: filtered,
      categories: computeCategorySummary(filtered),
    });
  });

  router.get('/propagate', requireAuth, async (req, res) => {
    const noradId = Number(req.query.noradId);
    if (!Number.isInteger(noradId) || noradId <= 0) {
      res.status(400).json({
        status: 'invalid',
        classification: 'UNAVAILABLE_DATA',
        error: 'A valid positive numeric NORAD catalog ID is required.',
      });
      return;
    }

    const timestampIso =
      typeof req.query.timestamp === 'string' ? req.query.timestamp : undefined;
    const horizonHoursRaw = Number(req.query.horizonHours);
    const horizonHours = Number.isFinite(horizonHoursRaw) ? horizonHoursRaw : 24;

    const obsLatRaw =
      typeof req.query.observerLat === 'string' && req.query.observerLat.trim() !== ''
        ? Number(req.query.observerLat)
        : null;
    const obsLonRaw =
      typeof req.query.observerLon === 'string' && req.query.observerLon.trim() !== ''
        ? Number(req.query.observerLon)
        : null;

    const result = await propagateSatelliteAtTime({
      noradId,
      timestampIso,
      horizonHours,
      observerLat: obsLatRaw,
      observerLon: obsLonRaw,
    });

    const httpStatus = result.status === 'invalid' ? 404 : 200;
    res.status(httpStatus).json(result);
  });

  router.get('/favorites', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const stored = await userStore.findById(req.user.id);
    res.json({
      favoriteNoradIds: Array.isArray(stored?.favoriteNoradIds)
        ? stored.favoriteNoradIds
        : [],
    });
  });

  router.post('/favorites/toggle', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const noradId = Number(req.body?.noradId);
    if (!Number.isInteger(noradId) || noradId <= 0) {
      res.status(400).json({ error: 'A valid positive integer NORAD ID is required.' });
      return;
    }

    const stored = await userStore.findById(req.user.id);
    if (!stored) {
      res.status(404).json({ error: 'Authenticated user record not found.' });
      return;
    }

    const current = Array.isArray(stored.favoriteNoradIds)
      ? stored.favoriteNoradIds
      : [];
    const exists = current.includes(noradId);
    const next = exists
      ? current.filter((id) => id !== noradId)
      : [...current, noradId];

    const updated = await userStore.updateById(req.user.id, {
      favoriteNoradIds: next,
    });

    res.json({
      favorited: !exists,
      favoriteNoradIds: updated?.favoriteNoradIds ?? next,
    });
  });

  router.get('/spacecraft-photo', requireAuth, async (req, res) => {
    const noradId = Number(req.query.noradId);
    const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    const objectType =
      typeof req.query.objectType === 'string' ? req.query.objectType.trim().toUpperCase() : 'PAYLOAD';

    if (!Number.isInteger(noradId) || noradId <= 0 || !name) {
      res.status(400).json({
        available: false,
        imageUrl: null,
        title: null,
        nasaId: null,
        center: null,
        source: 'NASA Image and Video Library',
        classification: 'UNAVAILABLE_DATA',
        reason: 'Valid noradId and name are required.',
      });
      return;
    }

    if (objectType === 'DEBRIS' || objectType === 'ROCKET BODY' || /\bDEB\b|\bR\/B\b/i.test(name)) {
      res.json({
        available: false,
        imageUrl: null,
        title: null,
        nasaId: null,
        center: null,
        source: 'NASA Image and Video Library',
        classification: 'UNAVAILABLE_DATA',
        reason: 'No archival spacecraft photography exists for debris or spent rocket bodies.',
      });
      return;
    }

    const cacheKey = `v2:${noradId}:${name.toUpperCase()}`;
    const cached = photoCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.result);
      return;
    }

    const pinnedNasaId = KNOWN_MISSION_NASA_IDS[noradId];
    const query = buildSpacecraftPhotoQuery(noradId, name);
    const nasaUrl = pinnedNasaId
      ? `https://images-api.nasa.gov/search?nasa_id=${encodeURIComponent(pinnedNasaId)}&media_type=image`
      : `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=12`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(nasaUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);

      if (!response.ok) {
        res.json({
          available: false,
          imageUrl: null,
          title: null,
          nasaId: null,
          center: null,
          source: 'NASA Image and Video Library',
          classification: 'UNAVAILABLE_DATA',
          reason: `NASA Images API responded HTTP ${response.status}.`,
        });
        return;
      }

      const json = (await response.json().catch(() => null)) as {
        collection?: {
          items?: Array<{
            data?: Array<{ title?: string; nasa_id?: string; center?: string }>;
            links?: Array<{ href?: string; rel?: string; render?: string }>;
          }>;
        };
      } | null;

      const items = Array.isArray(json?.collection?.items) ? json.collection.items : [];
      const realPhotoItems = items.filter((item) => {
        const t = (item.data?.[0]?.title ?? '').toLowerCase();
        return (
          !t.includes('artist') &&
          !t.includes('illustration') &&
          !t.includes('diagram') &&
          !t.includes('cubesat') &&
          !t.includes('astronaut') &&
          !t.includes('earth observation')
        );
      });
      const candidateItems = realPhotoItems.length > 0 ? realPhotoItems : items;

      let chosen: SpacecraftPhotoResult = {
        available: false,
        imageUrl: null,
        title: null,
        nasaId: null,
        center: null,
        source: 'NASA Image and Video Library',
        classification: 'UNAVAILABLE_DATA',
        reason: 'No matching archived photograph returned.',
      };

      for (const item of candidateItems) {
        const link = item.links?.find(
          (l) => typeof l.href === 'string' && l.href.startsWith('https://') && l.render === 'image'
        );
        const meta = item.data?.[0];
        if (link?.href) {
          const crispHref = link.href.includes('~thumb.jpg')
            ? link.href.replace('~thumb.jpg', '~medium.jpg')
            : link.href;
          chosen = {
            available: true,
            imageUrl: crispHref,
            title: meta?.title ?? name,
            nasaId: meta?.nasa_id ?? null,
            center: meta?.center ?? null,
            source: 'NASA Image and Video Library',
            classification: 'REAL_PUBLIC_DATA',
          };
          break;
        }
      }

      photoCache.set(cacheKey, {
        expiresAt: Date.now() + PHOTO_CACHE_TTL_MS,
        result: chosen,
      });
      res.json(chosen);
    } catch (err) {
      clearTimeout(timer);
      res.json({
        available: false,
        imageUrl: null,
        title: null,
        nasaId: null,
        center: null,
        source: 'NASA Image and Video Library',
        classification: 'UNAVAILABLE_DATA',
        reason: err instanceof Error ? err.message : 'NASA Images API unreachable.',
      });
    }
  });

  return router;
}
