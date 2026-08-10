"""
storage/db.py
================
One lazily-created MongoDB connection for the Python microservice,
used only by storage/model_store.py (GridFS model registry). This is a
SEPARATE connection from Node's Mongoose connection by necessity — they're
different processes/languages — but within THIS process it's a singleton,
so nothing here ever opens more than one connection (Requirement: "Do not
create duplicate MongoDB connections").

Only ever touched when MODEL_STORAGE_MODE=gridfs (or when running
scripts/upload_models_to_gridfs.py). Local-dev mode never imports this.
"""

import logging

import config

logger = logging.getLogger(__name__)

_client = None
_db = None


def get_client():
    global _client
    if _client is None:
        if not config.MONGODB_URI:
            raise RuntimeError(
                "MONGODB_URI is not set. Required when MODEL_STORAGE_MODE=gridfs "
                "or when running scripts/upload_models_to_gridfs.py."
            )
        from pymongo import MongoClient
        _client = MongoClient(config.MONGODB_URI)
        logger.info("Connected to MongoDB (db=%s)", config.MONGODB_DB_NAME)
    return _client


def get_db():
    global _db
    if _db is None:
        _db = get_client()[config.MONGODB_DB_NAME]
    return _db