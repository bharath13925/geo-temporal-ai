/**
 * geoBounds.js
 * ===============
 * IMPORTANT HONESTY NOTE:
 * predict.py's `maps` payload is a set of flat base64 PNGs (512x512,
 * resized) — the response does NOT include the raster's actual corner
 * coordinates or CRS transform, only `center_lat` / `center_lon` and
 * `image_size` {height, width} (the ORIGINAL pixel dimensions before the
 * 512x512 resize, at the known 10m/pixel Sentinel-2 resolution).
 *
 * That's enough to compute a reasonable APPROXIMATE bounding box (assumes
 * a simple north-up, unrotated raster centered on center_lat/center_lon),
 * which is accurate enough for the interactive viewer's zoom/pan/overlay
 * use case. It is NOT survey-grade — if you need pixel-perfect
 * georeferencing, expose the actual `transform`/`bounds` from
 * predict.py's rasterio dataset in the API response instead of deriving
 * this client-side.
 */

const METERS_PER_DEG_LAT = 111_320;
const PIXEL_SIZE_M = 10; // Sentinel-2 10m/pixel, matches predict.py's area math

export function approximateBounds(centerLat, centerLon, imageSize) {
  if (centerLat == null || centerLon == null || !imageSize) return null;

  const { height = 512, width = 512 } = imageSize;
  const halfHeightM = (height / 2) * PIXEL_SIZE_M;
  const halfWidthM  = (width / 2) * PIXEL_SIZE_M;

  const latDelta = halfHeightM / METERS_PER_DEG_LAT;
  const lonDelta = halfWidthM / (METERS_PER_DEG_LAT * Math.cos((centerLat * Math.PI) / 180));

  return [
    [centerLat - latDelta, centerLon - lonDelta], // SW
    [centerLat + latDelta, centerLon + lonDelta], // NE
  ];
}