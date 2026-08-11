"""
export_api.py
================
Prompt 9 — Professional GIS exports: GeoTIFF and Shapefile.

IMPORTANT — "Use my existing backend. Do not rerun inference.":
Both endpoints below take the ALREADY-COMPUTED `result` object (exactly
what predict_year_pair() returned — the same JSON your frontend already
has, whether from a live analysis or a saved History entry's
`rawResult`) and re-package it into a GIS file format. Neither endpoint
calls the predictor, touches TensorFlow, or reads Sentinel/label TIFs —
this is pure post-processing of data you already have.

GeoJSON / CSV / PDF are NOT here — they're plain JSON/text and are
generated client-side in DownloadPanel.jsx directly from the same
`result` object already sitting in the browser, so there's no reason to
round-trip them through a network call.

GEOREFERENCING (Change 25 / Section 23 fix):
Earlier versions of this file approximated GeoTIFF bounds from
`center_lat`/`center_lon` + `image_size` (a simple north-up box around
the scene centroid, assuming 10m/pixel) — the exact same lightweight
approximation InteractiveMapViewer.jsx's geoBounds.js uses purely for
on-screen visualization. That's fine for a Leaflet overlay, but it is
NOT survey-grade, and Section 23 of the spec explicitly requires GIS
EXPORTS to use the source raster's real transform/CRS instead.

predict.py now computes `result["raster_bounds"]` once per analysis —
the TRUE west/south/east/north bounds (EPSG:4326) derived by reprojecting
the source Sentinel-2 raster's actual four corner pixels through its real
affine transform + CRS (see GeoTemporalPredictor._raster_bounds_wgs84).
export_geotiff() below now uses THAT for georeferencing whenever it's
present, and only falls back to the old centroid approximation for older
cached History entries saved before this field existed (so nothing
already stored breaks) — with an explicit tag on the exported file
recording which method was used, so nobody mistakes an approximated
export for a survey-grade one.

Shapefile export was already correct: each point comes from
change_hotspots[].lat/lon, which predict.py always derives from the real
per-pixel transform (see GeoTemporalPredictor._pixel_to_latlon), not an
approximation — no change needed there.
"""

from __future__ import annotations

import io
import os
import json
import base64
import zipfile
import logging
import tempfile
import math

import numpy as np
from PIL import Image
from flask import Blueprint, request, jsonify, send_file

logger = logging.getLogger(__name__)

export_bp = Blueprint("export_bp", __name__)

METERS_PER_DEG_LAT = 111_320
PIXEL_SIZE_M = 10  # Sentinel-2 10m/pixel — matches predict.py's area math


def _approximate_bounds(center_lat: float, center_lon: float, image_size: dict):
    """
    FALLBACK ONLY (Change 25) — mirrors frontend/utils/geoBounds.js's
    lightweight centroid approximation exactly. Used ONLY when a result
    has no `raster_bounds` (i.e. it was saved by an older backend version,
    before real per-analysis georeferencing was computed). New analyses
    always carry real `raster_bounds` and never hit this path — see
    export_geotiff() below.
    """
    height = image_size.get("height", 512)
    width = image_size.get("width", 512)
    half_h_m = (height / 2) * PIXEL_SIZE_M
    half_w_m = (width / 2) * PIXEL_SIZE_M

    lat_delta = half_h_m / METERS_PER_DEG_LAT
    lon_delta = half_w_m / (METERS_PER_DEG_LAT * math.cos(math.radians(center_lat)))

    west, east = center_lon - lon_delta, center_lon + lon_delta
    south, north = center_lat - lat_delta, center_lat + lat_delta
    return west, south, east, north


def _resolve_export_bounds(result: dict):
    """
    Change 25 / Section 23 — picks the bounds to georeference a GeoTIFF
    export with, preferring the REAL source-raster bounds predict.py
    computes (`result["raster_bounds"]`) over the old centroid
    approximation. Returns (west, south, east, north, source_label).

    source_label is written into the exported GeoTIFF's tags so it's
    always transparent whether a given file is survey-accurate or an
    older approximated export.
    """
    raster_bounds = result.get("raster_bounds")
    if raster_bounds and all(
        raster_bounds.get(k) is not None for k in ("west", "south", "east", "north")
    ):
        return (
            raster_bounds["west"], raster_bounds["south"],
            raster_bounds["east"], raster_bounds["north"],
            "source_raster_transform",
        )

    # Fallback for analyses saved before raster_bounds existed.
    center_lat = result.get("center_lat")
    center_lon = result.get("center_lon")
    image_size = result.get("image_size") or {}
    if center_lat is None or center_lon is None:
        return None
    west, south, east, north = _approximate_bounds(center_lat, center_lon, image_size)
    return west, south, east, north, "approximated_centroid"


def _decode_png_layer(result: dict, layer: str) -> np.ndarray:
    maps = result.get("maps") or {}
    data_url = maps.get(layer)
    if not data_url:
        raise ValueError(f"Layer '{layer}' not present in result.maps.")
    # data_url looks like "data:image/png;base64,...."
    b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
    raw = base64.b64decode(b64)
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    return np.array(img)  # (H, W, 3) uint8


# ── GeoTIFF ────────────────────────────────────────────────────────────────

@export_bp.post("/export/geotiff")
def export_geotiff():
    """
    Body: { "result": <predict.py result object>, "layer": "changeMap" }
    layer options: beforeMap | afterMap | changeMap | transitionMap | confidenceMap
    Returns: image/tiff attachment, georeferenced in EPSG:4326.

    Change 25: uses result["raster_bounds"] (real source-raster geometry)
    when present; falls back to the old centroid approximation only for
    pre-existing cached results that predate this field.
    """
    try:
        import rasterio
        from rasterio.io import MemoryFile
        from rasterio.transform import from_bounds

        body = request.get_json(force=True)
        result = body.get("result")
        layer = body.get("layer", "changeMap")
        if not result:
            return jsonify({"success": False, "error": "Missing 'result' in request body."}), 400

        bounds_resolved = _resolve_export_bounds(result)
        if bounds_resolved is None:
            return jsonify({
                "success": False,
                "error": "result has neither raster_bounds nor center_lat/center_lon required for georeferencing.",
            }), 400
        west, south, east, north, bounds_source = bounds_resolved

        rgb = _decode_png_layer(result, layer)  # (H, W, 3)
        h, w = rgb.shape[0], rgb.shape[1]

        transform = from_bounds(west, south, east, north, w, h)

        memfile = MemoryFile()
        with memfile.open(
            driver="GTiff",
            height=h, width=w, count=3, dtype=rgb.dtype,
            crs="EPSG:4326", transform=transform,
            compress="lzw",
        ) as dataset:
            for band in range(3):
                dataset.write(rgb[:, :, band], band + 1)
            dataset.update_tags(
                source="GeoTemporal AI",
                layer=layer,
                year_start=str(result.get("year_start", "")),
                year_end=str(result.get("year_end", "")),
                bounds_source=bounds_source,
                note=(
                    "Bounds derived from the source raster's real transform/CRS."
                    if bounds_source == "source_raster_transform"
                    else "Bounds approximated from scene centroid + pixel count (10m/px) — "
                         "this result predates real-bounds georeferencing; re-run the analysis "
                         "for a survey-accurate export."
                ),
            )

        memfile.seek(0)
        filename = f"{layer}_{result.get('year_start','')}-{result.get('year_end','')}.tif"
        return send_file(
            io.BytesIO(memfile.read()),
            mimetype="image/tiff",
            as_attachment=True,
            download_name=filename,
        )

    except ValueError as e:
        return jsonify({"success": False, "error": str(e)}), 400
    except Exception as e:
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


# ── Shapefile (point shapefile of change hotspots) ──────────────────────────

@export_bp.post("/export/shapefile")
def export_shapefile():
    """
    Body: { "result": <predict.py result object> }
    Returns: application/zip containing hotspots.shp/.shx/.dbf/.prj —
    one point feature per entry in result.change_hotspots, with
    transition/area_ha/confidence/from_class/to_class as attributes.

    Already geospatially correct — each point comes directly from
    change_hotspots[].lat/lon, which predict.py derives per-hotspot from
    the REAL raster transform (GeoTemporalPredictor._pixel_to_latlon), not
    an approximation. No change needed for Section 23 here.
    """
    try:
        import shapefile  # pyshp

        body = request.get_json(force=True)
        result = body.get("result")
        if not result:
            return jsonify({"success": False, "error": "Missing 'result' in request body."}), 400

        hotspots = result.get("change_hotspots") or []
        if not hotspots:
            return jsonify({"success": False, "error": "result.change_hotspots is empty — nothing to export."}), 400

        shp_buf, shx_buf, dbf_buf = io.BytesIO(), io.BytesIO(), io.BytesIO()
        writer = shapefile.Writer(shp=shp_buf, shx=shx_buf, dbf=dbf_buf, shapeType=shapefile.POINT)
        writer.field("transition", "C", size=64)
        writer.field("area_ha", "N", decimal=4)
        writer.field("confidence", "N", decimal=1)
        writer.field("from_class", "C", size=32)
        writer.field("to_class", "C", size=32)

        for h in hotspots:
            lat, lon = h.get("lat"), h.get("lon")
            if lat is None or lon is None:
                continue
            writer.point(lon, lat)  # shapefile point order is (x=lon, y=lat)
            writer.record(
                transition=h.get("transition", "")[:64],
                area_ha=round(float(h.get("area_ha") or 0), 4),
                confidence=round(float(h.get("confidence") or 0), 1),
                from_class=h.get("from_class", "")[:32],
                to_class=h.get("to_class", "")[:32],
            )
        writer.close()

        # WGS84 .prj — standard well-known text, matches the lat/lon values
        # already returned by predict.py's _pixel_to_latlon (EPSG:4326).
        prj_wkt = (
            'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],'
            'PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
        )

        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("hotspots.shp", shp_buf.getvalue())
            zf.writestr("hotspots.shx", shx_buf.getvalue())
            zf.writestr("hotspots.dbf", dbf_buf.getvalue())
            zf.writestr("hotspots.prj", prj_wkt)
        zip_buf.seek(0)

        filename = f"hotspots_{result.get('year_start','')}-{result.get('year_end','')}.zip"
        return send_file(zip_buf, mimetype="application/zip", as_attachment=True, download_name=filename)

    except Exception as e:
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500