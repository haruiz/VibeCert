from __future__ import annotations

import csv
import io
from typing import Any

from fastapi import HTTPException, UploadFile


REQUIRED_COLUMNS = {"full_name"}
OPTIONAL_COLUMNS = {"certificate_title", "professor_name", "date", "course_title"}


def parse_csv_rows(file: UploadFile) -> list[dict[str, Any]]:
    raw = file.file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="CSV file is empty")

    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8 encoded") from exc

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV header is missing")

    normalized_headers = {h.strip() for h in reader.fieldnames if h}
    missing = REQUIRED_COLUMNS - normalized_headers
    if missing:
        missing_str = ", ".join(sorted(missing))
        raise HTTPException(status_code=400, detail=f"Missing required CSV column(s): {missing_str}")

    rows: list[dict[str, Any]] = []
    for i, row in enumerate(reader, start=2):
        item = {k.strip(): (v or "").strip() for k, v in row.items() if k}
        if not item.get("full_name"):
            raise HTTPException(status_code=400, detail=f"Row {i}: full_name is required")
        rows.append(item)

    if not rows:
        raise HTTPException(status_code=400, detail="CSV has no data rows")

    return rows
