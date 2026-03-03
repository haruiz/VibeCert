# Certificate Designer + Batch PDF Generator

A local-first full-stack app to design certificate layouts and generate one PDF certificate per student from CSV, then download all as a ZIP. This is a vibe-coded app built with Codex to create, style, and batch-produce certificates from a visual editor.

## Screenshot

![Certificate Designer UI](screenshot.png)

## Main features

- Visual certificate designer for positioning and resizing text elements on a live canvas.
- Background and signature asset uploads for branded certificate layouts.
- PDF preview generation before exporting the final batch.
- Batch certificate generation from CSV with one PDF per student bundled as a ZIP download.
- Save/load layout JSON so designs can be reused and iterated quickly.
- Support for multiple page sizes and background fit modes.

## Design decisions

- Coordinate system: **normalized units** (`0..1`) relative to page width/height. This keeps layouts resolution-independent and stable across zoom/responsive canvas.
- Canvas library: **React + Vite + react-rnd** for smooth drag/resize overlays and bounding boxes.
- PDF mapping: frontend uses top-left origin, backend converts to ReportLab bottom-left origin during rendering.
- Rendering engine: **FastAPI + ReportLab**. Background image fit modes (`contain`, `cover`, `stretch`) are supported and persisted in layout JSON.

## Repo structure

- `frontend/` React + Vite designer UI
- `backend/` FastAPI API + PDF generation
- `samples/students.csv` sample CSV input
- `samples/sample_layout.json` sample layout JSON
- `uploads/` uploaded background/signature images (runtime)

## Layout JSON schema

```json
{
  "page_size": "A4_LANDSCAPE",
  "background_fit_mode": "contain",
  "units": "normalized",
  "elements": [
    {
      "id": "student-name",
      "type": "text",
      "role": "student_name",
      "x": 0.18,
      "y": 0.42,
      "w": 0.64,
      "h": 0.11,
      "rotation": 0,
      "fontSize": 40,
      "fontFamily": "Helvetica",
      "fontWeight": "bold",
      "align": "center",
      "color": "#111111"
    }
  ]
}
```

`role` supports: `student_name`, `professor_name`, `certificate_title`, `signature`, `date`, `course_title`, `custom_text`.

For `custom_text` elements, include `staticText` in the element JSON.

## API endpoints

- `POST /api/upload/background` -> `{ asset_id, url }`
- `POST /api/upload/signature` -> `{ asset_id, url }`
- `POST /api/preview` -> PDF (`application/pdf`)
- `POST /api/generate` -> ZIP (`application/zip`)

Assets are stored on disk under `uploads/` with unique IDs.

---

## Run instructions

For the quickest local startup from the repo root, use:

```bash
./run_app.sh
```

This helper script starts both the backend and frontend together.

### Backend (FastAPI)

#### macOS/Linux

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### Windows (PowerShell)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API base: `http://localhost:8000`

### Frontend (React + Vite)

#### macOS/Linux/Windows

```bash
cd frontend
npm install
npm run dev
```

UI base: `http://localhost:5173`

If backend runs elsewhere, set:

```bash
# macOS/Linux
export VITE_API_BASE=http://localhost:8000

# Windows PowerShell
$env:VITE_API_BASE="http://localhost:8000"
```

## Usage flow

1. Upload one background image.
2. Upload professor signature image (optional but recommended).
3. Design elements on canvas (drag/resize/select and edit properties in right panel).
4. Use `Add text field` to place extra static text such as issuer name or award language.
5. Set global defaults (title/professor/date/course title).
6. Save layout JSON (optional) or load existing layout JSON.
7. Preview sample PDF.
8. Upload CSV and click **Generate all** to download `certificates.zip`.

## CSV format

Required column:
- `full_name`

Optional columns:
- `certificate_title`
- `professor_name`
- `date`
- `course_title`

Missing optional values fall back to UI defaults.

Example (`samples/students.csv`):

```csv
full_name,certificate_title,professor_name,date,course_title
Alice Johnson,Certificate of Attendance,Dr. Maya Chen,March 5,Data Science Bootcamp
Brian Lee,Certificate of Attendance,Dr. Maya Chen,March 5,Data Science Bootcamp
```

## Notes

- Supported page sizes: `A4_LANDSCAPE`, `LETTER_LANDSCAPE`.
- Filename sanitization: `{full_name}_certificate.pdf` (unsafe characters stripped).
- CSV parsing supports UTF-8 and UTF-8 BOM.
