from __future__ import annotations

import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError


APP_ROOT = Path(__file__).resolve().parent.parent
UPLOAD_ROOT = APP_ROOT.parent / "uploads"
UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)


def _sanitize_extension(filename: str | None) -> str:
    return ".png"


def save_upload(file: UploadFile, prefix: str) -> tuple[str, Path]:
    ext = _sanitize_extension(file.filename)
    asset_id = f"{prefix}_{secrets.token_hex(8)}{ext}"
    out_path = UPLOAD_ROOT / asset_id

    try:
        file.file.seek(0)
        image = Image.open(file.file)
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Uploaded file is not a readable image") from exc

    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA")

    image.save(out_path, format="PNG")

    return asset_id, out_path


def resolve_asset(asset_id: str) -> Path:
    path = (UPLOAD_ROOT / asset_id).resolve()
    if not str(path).startswith(str(UPLOAD_ROOT.resolve())):
        raise HTTPException(status_code=400, detail="Invalid asset path")
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Asset not found: {asset_id}")
    return path
