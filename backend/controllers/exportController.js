/**
 * exportController.js
 * =======================
 * Prompt 9 — proxies the two GIS export formats that need real
 * geospatial libraries (GeoTIFF, Shapefile) through to the Python
 * microservice's export_api.py, keeping the "React -> Node -> Python"
 * layering consistent with the rest of the app. No inference is run —
 * the client posts the `result` object it already has (from a live
 * analysis or a History entry's rawResult) and gets a file back.
 */

const axios = require("axios");

const PYTHON_BASE = process.env.PYTHON_API_URL || "http://localhost:5001";

const python = axios.create({
  baseURL: PYTHON_BASE,
  timeout: 60_000, // exports are fast — this is not an inference call
});

async function proxyExport(req, res, pythonPath) {
  try {
    const { result, layer } = req.body;
    if (!result) {
      return res.status(400).json({ success: false, message: "Missing 'result' in request body." });
    }

    const response = await python.post(pythonPath, { result, layer }, {
      responseType: "arraybuffer",
      validateStatus: () => true, // handle non-2xx ourselves so we can relay Flask's JSON error body
    });

    const contentType = response.headers["content-type"] || "application/octet-stream";

    if (response.status >= 400) {
      // Flask returned a JSON error body on failure — relay it as JSON.
      let message = "Export failed.";
      try {
        message = JSON.parse(Buffer.from(response.data).toString("utf-8")).error || message;
      } catch {
        /* body wasn't JSON — fall back to generic message */
      }
      return res.status(response.status).json({ success: false, message });
    }

    const disposition = response.headers["content-disposition"];
    res.set("Content-Type", contentType);
    if (disposition) res.set("Content-Disposition", disposition);
    return res.status(200).send(Buffer.from(response.data));

  } catch (err) {
    if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
      return res.status(503).json({
        success: false,
        message: "Python microservice is unavailable. Make sure predict_api.py is running.",
      });
    }
    console.error("proxyExport error:", err.message);
    return res.status(500).json({ success: false, message: "Internal server error during export." });
  }
}

// POST /api/export/geotiff   body: { result, layer }
const exportGeoTiff = (req, res) => proxyExport(req, res, "/export/geotiff");

// POST /api/export/shapefile   body: { result }
const exportShapefile = (req, res) => proxyExport(req, res, "/export/shapefile");

module.exports = { exportGeoTiff, exportShapefile };