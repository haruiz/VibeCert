from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from .csv_service import parse_csv_rows
from .pdf_service import build_zip, render_certificate_pdf
from .schemas import LayoutJson, PreviewRequest, UploadResponse
from .storage import UPLOAD_ROOT, resolve_asset, save_upload

app = FastAPI(title="Certificate Generator API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_ROOT)), name="uploads")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/upload/background", response_model=UploadResponse)
def upload_background(file: UploadFile = File(...)) -> UploadResponse:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Background must be an image file")
    asset_id, _ = save_upload(file, "bg")
    return UploadResponse(asset_id=asset_id, url=f"/uploads/{asset_id}")


@app.post("/api/upload/signature", response_model=UploadResponse)
def upload_signature(file: UploadFile = File(...)) -> UploadResponse:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Signature must be an image file")
    asset_id, _ = save_upload(file, "sig")
    return UploadResponse(asset_id=asset_id, url=f"/uploads/{asset_id}")


def _merge_values(record: dict[str, str], defaults: dict[str, str]) -> dict[str, str]:
    result: dict[str, str] = {}
    keys = ["full_name", "certificate_title", "professor_name", "date", "course_title"]
    for key in keys:
        row_value = (record.get(key) or "").strip()
        default_value = (defaults.get(key) or "").strip()
        result[key] = row_value or default_value

    result["student_name"] = result["full_name"]
    return result


@app.post("/api/preview")
def preview_certificate(payload: PreviewRequest) -> Response:
    bg = resolve_asset(payload.background_asset_id)
    sig = resolve_asset(payload.signature_asset_id) if payload.signature_asset_id else None

    values = _merge_values(payload.sample_values, payload.defaults)
    pdf_bytes = render_certificate_pdf(payload.layout_json, bg, sig, values)
    return Response(content=pdf_bytes, media_type="application/pdf")


@app.post("/api/generate")
def generate_certificates(
    csv_file: UploadFile = File(...),
    layout_json: str = Form(...),
    defaults_json: str = Form("{}"),
    background_asset_id: str = Form(...),
    signature_asset_id: str | None = Form(None),
) -> Response:
    try:
        parsed_layout = LayoutJson.model_validate(json.loads(layout_json))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid layout_json: {exc}") from exc

    try:
        defaults: dict[str, str] = json.loads(defaults_json)
        if not isinstance(defaults, dict):
            raise ValueError("defaults_json must be an object")
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid defaults_json: {exc}") from exc

    rows = parse_csv_rows(csv_file)
    bg = resolve_asset(background_asset_id)
    sig = resolve_asset(signature_asset_id) if signature_asset_id else None

    certs: list[tuple[str, bytes]] = []
    for row in rows:
        values = _merge_values(row, defaults)
        pdf_bytes = render_certificate_pdf(parsed_layout, bg, sig, values)
        certs.append((values["full_name"], pdf_bytes))

    zip_bytes = build_zip(certs)
    headers = {"Content-Disposition": 'attachment; filename="certificates.zip"'}
    return Response(content=zip_bytes, media_type="application/zip", headers=headers)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
