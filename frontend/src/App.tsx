import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { Rnd } from 'react-rnd';

import { assetUrl, generateZip, previewPdf, uploadAsset } from './api/client';
import { clampNorm, pageDimensions } from './utils/page';
import type { ElementRole, FitMode, LayoutElement, LayoutJson, PageSize } from './types/layout';

const DEFAULT_LAYOUT: LayoutJson = {
  page_size: 'A4_LANDSCAPE',
  background_fit_mode: 'contain',
  units: 'normalized',
  elements: [
    {
      id: 'certificate-title',
      type: 'text',
      role: 'certificate_title',
      x: 0.2,
      y: 0.16,
      w: 0.6,
      h: 0.1,
      fontSize: 44,
      fontFamily: 'Helvetica',
      fontWeight: 'bold',
      align: 'center',
      color: '#111111',
    },
    {
      id: 'student-name',
      type: 'text',
      role: 'student_name',
      x: 0.18,
      y: 0.42,
      w: 0.64,
      h: 0.11,
      fontSize: 40,
      fontFamily: 'Helvetica',
      fontWeight: 'bold',
      align: 'center',
      color: '#111111',
    },
    {
      id: 'course-title',
      type: 'text',
      role: 'course_title',
      x: 0.2,
      y: 0.56,
      w: 0.6,
      h: 0.08,
      fontSize: 24,
      fontFamily: 'Helvetica',
      fontWeight: 'normal',
      align: 'center',
      color: '#222222',
    },
    {
      id: 'prof-name',
      type: 'text',
      role: 'professor_name',
      x: 0.62,
      y: 0.83,
      w: 0.28,
      h: 0.06,
      fontSize: 24,
      fontFamily: 'Helvetica',
      fontWeight: 'bold',
      align: 'center',
      color: '#111111',
    },
    {
      id: 'date-text',
      type: 'text',
      role: 'date',
      x: 0.1,
      y: 0.83,
      w: 0.25,
      h: 0.06,
      fontSize: 20,
      fontFamily: 'Helvetica',
      fontWeight: 'normal',
      align: 'left',
      color: '#111111',
    },
    {
      id: 'signature',
      type: 'image',
      role: 'signature',
      x: 0.64,
      y: 0.69,
      w: 0.22,
      h: 0.12,
      imageFit: 'contain',
      rotation: 0,
    },
  ],
};

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

function textPreview(role: string, defaults: Record<string, string>): string {
  switch (role) {
    case 'student_name':
      return 'Sample Student';
    case 'professor_name':
      return defaults.professor_name || 'Professor Name';
    case 'certificate_title':
      return defaults.certificate_title || 'Certificate of Attendance';
    case 'date':
      return defaults.date || '2026-02-27';
    case 'course_title':
      return defaults.course_title || 'Course Title';
    default:
      return role;
  }
}

const TEXT_ROLE_OPTIONS: Array<{ value: ElementRole; label: string }> = [
  { value: 'student_name', label: 'Student name' },
  { value: 'professor_name', label: 'Professor name' },
  { value: 'certificate_title', label: 'Certificate title' },
  { value: 'date', label: 'Date' },
  { value: 'course_title', label: 'Course title' },
  { value: 'custom_text', label: 'Custom text' },
];

type SignatureMode = 'upload' | 'draw';
type GuideState = { vertical: boolean; horizontal: boolean };

function SignaturePad(props: {
  disabled: boolean;
  onSave: (file: File) => Promise<void>;
  onMessage: (message: string) => void;
}): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ratio = window.devicePixelRatio || 1;
    const width = 320;
    const height = 140;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#111111';
    ctx.clearRect(0, 0, width, height);
  }, []);

  function getPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>): void {
    const canvas = canvasRef.current;
    if (!canvas || props.disabled) return;
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getPoint(event);
  }

  function draw(event: PointerEvent<HTMLCanvasElement>): void {
    if (!drawingRef.current || props.disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPointRef.current) return;

    const point = getPoint(event);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPointRef.current = point;
  }

  function stopDrawing(event?: PointerEvent<HTMLCanvasElement>): void {
    if (event && canvasRef.current?.hasPointerCapture(event.pointerId)) {
      canvasRef.current.releasePointerCapture(event.pointerId);
    }
    drawingRef.current = false;
    lastPointRef.current = null;
  }

  function clear(): void {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    props.onMessage('Signature pad cleared.');
  }

  async function save(): Promise<void> {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      props.onMessage('Failed to export drawn signature.');
      return;
    }
    const file = new File([blob], 'drawn-signature.png', { type: 'image/png' });
    await props.onSave(file);
  }

  return (
    <div className="signature-pad">
      <canvas
        ref={canvasRef}
        className="signature-canvas"
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={stopDrawing}
        onPointerLeave={stopDrawing}
      />
      <div className="signature-pad-actions">
        <button type="button" disabled={props.disabled} onClick={clear}>
          Clear
        </button>
        <button type="button" disabled={props.disabled} onClick={() => void save()}>
          Use drawn signature
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const SNAP_THRESHOLD = 8;
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarSignatureInputRef = useRef<HTMLInputElement | null>(null);
  const panelSignatureInputRef = useRef<HTMLInputElement | null>(null);
  const layoutInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [layout, setLayout] = useState<LayoutJson>(DEFAULT_LAYOUT);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_LAYOUT.elements[0].id);
  const [zoom, setZoom] = useState<number>(100);
  const [backgroundAssetId, setBackgroundAssetId] = useState<string>('');
  const [backgroundUrl, setBackgroundUrl] = useState<string>('');
  const [signatureAssetId, setSignatureAssetId] = useState<string>('');
  const [signatureUrl, setSignatureUrl] = useState<string>('');
  const [signatureMode, setSignatureMode] = useState<SignatureMode>('upload');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const [guideState, setGuideState] = useState<GuideState>({ vertical: false, horizontal: false });
  const [isTransforming, setIsTransforming] = useState<boolean>(false);
  const [defaults, setDefaults] = useState<Record<string, string>>({
    certificate_title: 'Certificate of Attendance',
    professor_name: 'Dr. Smith',
    date: 'February 27, 2026',
    course_title: 'Introduction to Advanced Topics',
  });
  const [showDate, setShowDate] = useState<boolean>(true);
  const [showCourseTitle, setShowCourseTitle] = useState<boolean>(true);

  const page = useMemo(() => pageDimensions(layout.page_size), [layout.page_size]);
  const selectedElement = layout.elements.find((el) => el.id === selectedId) || null;
  function updateElement(id: string, updater: (el: LayoutElement) => LayoutElement): void {
    setLayout((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? updater(el) : el)),
    }));
  }

  function onDragStop(id: string, x: number, y: number): void {
    const element = layout.elements.find((el) => el.id === id);
    if (!element) return;
    const snapped = getSnapPosition(x, y, element.w * page.width, element.h * page.height);
    updateElement(id, (el) => ({
      ...el,
      x: clampNorm(snapped.x / page.width),
      y: clampNorm(snapped.y / page.height),
    }));
    setIsTransforming(false);
    setGuideState({ vertical: false, horizontal: false });
  }

  function onResizeStop(id: string, w: number, h: number, x: number, y: number): void {
    const snapped = getSnapPosition(x, y, w, h);
    updateElement(id, (el) => ({
      ...el,
      x: clampNorm(snapped.x / page.width),
      y: clampNorm(snapped.y / page.height),
      w: clampNorm(w / page.width),
      h: clampNorm(h / page.height),
    }));
    setIsTransforming(false);
    setGuideState({ vertical: false, horizontal: false });
  }

  function getSnapPosition(x: number, y: number, w: number, h: number): { x: number; y: number; vertical: boolean; horizontal: boolean } {
    const centerX = x + w / 2;
    const centerY = y + h / 2;
    const pageCenterX = page.width / 2;
    const pageCenterY = page.height / 2;

    const snapVertical = Math.abs(centerX - pageCenterX) <= SNAP_THRESHOLD;
    const snapHorizontal = Math.abs(centerY - pageCenterY) <= SNAP_THRESHOLD;

    return {
      x: snapVertical ? pageCenterX - w / 2 : x,
      y: snapHorizontal ? pageCenterY - h / 2 : y,
      vertical: snapVertical,
      horizontal: snapHorizontal,
    };
  }

  function updateGuides(x: number, y: number, w: number, h: number): void {
    const snap = getSnapPosition(x, y, w, h);
    setGuideState({ vertical: snap.vertical, horizontal: snap.horizontal });
  }

  async function handleUpload(kind: 'background' | 'signature', file: File | null): Promise<void> {
    if (!file) return;
    setBusy(true);
    setMessage('Uploading...');
    try {
      const res = await uploadAsset(file, kind);
      const fullUrl = assetUrl(res.url);
      if (kind === 'background') {
        setBackgroundAssetId(res.asset_id);
        setBackgroundUrl(fullUrl);
      } else {
        setSignatureAssetId(res.asset_id);
        setSignatureUrl(fullUrl);
      }
      setMessage(`${kind} uploaded.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      if (kind === 'background' && backgroundInputRef.current) {
        backgroundInputRef.current.value = '';
      }
      if (kind === 'signature') {
        if (toolbarSignatureInputRef.current) {
          toolbarSignatureInputRef.current.value = '';
        }
        if (panelSignatureInputRef.current) {
          panelSignatureInputRef.current.value = '';
        }
      }
      setBusy(false);
    }
  }

  function exportLayout(): void {
    const blob = new Blob([JSON.stringify(layout, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'layout.json');
  }

  function importLayout(file: File | null): void {
    if (!file) return;
    file.text().then((raw) => {
      try {
        const parsed = JSON.parse(raw) as LayoutJson;
        if (!parsed || parsed.units !== 'normalized' || !Array.isArray(parsed.elements)) {
          throw new Error('Invalid layout format');
        }
        setLayout(parsed);
        setSelectedId(parsed.elements[0]?.id ?? '');
        setBackgroundAssetId('');
        setBackgroundUrl('');
        setSignatureAssetId('');
        setSignatureUrl('');
        setCsvFile(null);
        if (backgroundInputRef.current) {
          backgroundInputRef.current.value = '';
        }
        if (toolbarSignatureInputRef.current) {
          toolbarSignatureInputRef.current.value = '';
        }
        if (panelSignatureInputRef.current) {
          panelSignatureInputRef.current.value = '';
        }
        if (csvInputRef.current) {
          csvInputRef.current.value = '';
        }
        if (layoutInputRef.current) {
          layoutInputRef.current.value = '';
        }
        setMessage('Layout loaded.');
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Invalid layout JSON');
      }
    });
  }

  async function handlePreview(): Promise<void> {
    if (!backgroundAssetId) {
      setMessage('Upload background image first.');
      return;
    }
    setBusy(true);
    setMessage('Generating preview PDF...');
    try {
      const previewBlob = await previewPdf({
        layout_json: layout,
        background_asset_id: backgroundAssetId,
        signature_asset_id: signatureAssetId || undefined,
        defaults,
        sample_values: {
          full_name: 'Sample Student',
          professor_name: defaults.professor_name,
          certificate_title: defaults.certificate_title,
          date: showDate ? defaults.date : '',
          course_title: showCourseTitle ? defaults.course_title : '',
        },
      });
      downloadBlob(previewBlob, 'certificate_preview.pdf');
      setMessage('Preview downloaded.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate(): Promise<void> {
    if (!backgroundAssetId) {
      setMessage('Background image is required.');
      return;
    }
    if (!csvFile) {
      setMessage('CSV file is required.');
      return;
    }

    const payloadDefaults = {
      ...defaults,
      date: showDate ? defaults.date : '',
      course_title: showCourseTitle ? defaults.course_title : '',
    };

    setBusy(true);
    setMessage('Generating all certificates...');
    try {
      const zipBlob = await generateZip({
        csv: csvFile,
        layout,
        defaults: payloadDefaults,
        backgroundAssetId,
        signatureAssetId: signatureAssetId || undefined,
      });
      downloadBlob(zipBlob, 'certificates.zip');
      setMessage('ZIP downloaded.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setBusy(false);
    }
  }

  function setPageSize(value: PageSize): void {
    setLayout((prev) => ({ ...prev, page_size: value }));
  }

  function setBackgroundMode(value: FitMode): void {
    setLayout((prev) => ({ ...prev, background_fit_mode: value }));
  }

  function addCustomTextField(): void {
    const id = `custom-text-${Date.now()}`;
    const element: LayoutElement = {
      id,
      type: 'text',
      role: 'custom_text',
      staticText: 'Presented by Example University',
      x: 0.2,
      y: 0.68,
      w: 0.6,
      h: 0.06,
      rotation: 0,
      fontSize: 22,
      fontFamily: 'Helvetica',
      fontWeight: 'normal',
      align: 'center',
      color: '#111111',
    };
    setLayout((prev) => ({ ...prev, elements: [...prev.elements, element] }));
    setSelectedId(id);
    setMessage('Custom text field added.');
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <h1>Certificate Designer & Batch PDF Generator</h1>
        <p>Units: normalized [0..1] relative to page width/height.</p>
      </header>

      <div className="toolbar">
        <label>
          Upload background image
          <input
            ref={backgroundInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleUpload('background', e.target.files?.[0] ?? null)}
          />
        </label>
        <label>
          Upload signature image
          <input
            ref={toolbarSignatureInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleUpload('signature', e.target.files?.[0] ?? null)}
          />
        </label>
        <label>
          Page size
          <select value={layout.page_size} onChange={(e) => setPageSize(e.target.value as PageSize)}>
            <option value="A4_LANDSCAPE">A4 landscape</option>
            <option value="LETTER_LANDSCAPE">Letter landscape</option>
          </select>
        </label>
        <label>
          Background fit
          <select value={layout.background_fit_mode} onChange={(e) => setBackgroundMode(e.target.value as FitMode)}>
            <option value="contain">Contain</option>
            <option value="cover">Cover</option>
            <option value="stretch">Stretch</option>
          </select>
        </label>
        <label>
          Zoom ({zoom}%)
          <input type="range" min={25} max={200} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
        <button type="button" onClick={addCustomTextField}>Add text field</button>
        <button type="button" onClick={exportLayout}>Save layout</button>
        <label>
          Load layout
          <input
            ref={layoutInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => importLayout(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      <div className="main-grid">
        <section className="canvas-section">
          <div
            className="canvas-wrapper"
            style={{ width: page.width * (zoom / 100), height: page.height * (zoom / 100) }}
          >
            <div
              className="canvas-base"
              style={{ width: page.width, height: page.height, transform: `scale(${zoom / 100})` }}
            >
              {backgroundUrl ? (
                <img
                  className={`background fit-${layout.background_fit_mode}`}
                  src={backgroundUrl}
                  alt="Certificate background"
                />
              ) : (
                <div className="background placeholder">Upload a background image</div>
              )}
              <div className={`center-guide vertical ${isTransforming && guideState.vertical ? 'active' : ''}`} />
              <div className={`center-guide horizontal ${isTransforming && guideState.horizontal ? 'active' : ''}`} />

              {layout.elements
                .filter((el) => (showDate ? true : el.role !== 'date'))
                .filter((el) => (showCourseTitle ? true : el.role !== 'course_title'))
                .map((el) => {
                  const px = {
                    x: el.x * page.width,
                    y: el.y * page.height,
                    w: el.w * page.width,
                    h: el.h * page.height,
                  };

                  const isSelected = selectedId === el.id;
                  return (
                    <Rnd
                      key={el.id}
                      size={{ width: px.w, height: px.h }}
                      position={{ x: px.x, y: px.y }}
                      bounds="parent"
                      onDrag={(_e, data) => updateGuides(data.x, data.y, px.w, px.h)}
                      onDragStop={(_e, data) => onDragStop(el.id, data.x, data.y)}
                      onResize={(_e, _dir, ref, _delta, pos) =>
                        updateGuides(
                          pos.x,
                          pos.y,
                          Number.parseFloat(ref.style.width),
                          Number.parseFloat(ref.style.height),
                        )
                      }
                      onResizeStop={(_e, _dir, ref, _delta, pos) =>
                        onResizeStop(
                          el.id,
                          Number.parseFloat(ref.style.width),
                          Number.parseFloat(ref.style.height),
                          pos.x,
                          pos.y,
                        )
                      }
                      onClick={() => setSelectedId(el.id)}
                      onDragStart={() => {
                        setSelectedId(el.id);
                        setIsTransforming(true);
                        updateGuides(px.x, px.y, px.w, px.h);
                      }}
                      onResizeStart={() => {
                        setSelectedId(el.id);
                        setIsTransforming(true);
                        updateGuides(px.x, px.y, px.w, px.h);
                      }}
                      className={`overlay ${isSelected ? 'selected' : ''}`}
                    >
                      {el.type === 'text' ? (
                        <div
                          className="overlay-text"
                          style={{
                            fontSize: el.fontSize,
                            fontWeight: el.fontWeight,
                            color: el.color,
                            textAlign: el.align,
                            fontFamily: el.fontFamily || 'Helvetica, Arial, sans-serif',
                            transform: `rotate(${el.rotation || 0}deg)`,
                            justifyContent:
                              el.align === 'right' ? 'flex-end' : el.align === 'center' ? 'center' : 'flex-start',
                          }}
                        >
                          {el.role === 'custom_text' ? el.staticText || 'Custom text' : textPreview(el.role, defaults)}
                        </div>
                      ) : (
                        <div className="overlay-image-wrap" style={{ transform: `rotate(${el.rotation || 0}deg)` }}>
                          {signatureUrl ? (
                            <img src={signatureUrl} className={`signature fit-${el.imageFit || 'contain'}`} alt="signature" />
                          ) : (
                            <span className="image-placeholder">Signature</span>
                          )}
                        </div>
                      )}
                      <span className="role-tag">{el.role === 'custom_text' ? 'custom text' : el.role}</span>
                    </Rnd>
                  );
                })}
            </div>
          </div>
        </section>

        <aside className="panel">
          <h2>Global defaults</h2>
          <h2>Signature source</h2>
          <div className="segmented">
            <button
              type="button"
              className={signatureMode === 'upload' ? 'secondary active' : 'secondary'}
              onClick={() => setSignatureMode('upload')}
            >
              Upload image
            </button>
            <button
              type="button"
              className={signatureMode === 'draw' ? 'secondary active' : 'secondary'}
              onClick={() => setSignatureMode('draw')}
            >
              Draw on canvas
            </button>
          </div>
          {signatureMode === 'upload' ? (
            <label>
              Signature image
              <input
                ref={panelSignatureInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUpload('signature', e.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <SignaturePad
              disabled={busy}
              onMessage={setMessage}
              onSave={async (file) => {
                await handleUpload('signature', file);
              }}
            />
          )}
          {signatureUrl ? <img className="signature-preview" src={signatureUrl} alt="Active signature asset" /> : null}

          <h2>Global defaults</h2>
          <label>
            Default certificate title
            <input
              value={defaults.certificate_title}
              onChange={(e) => setDefaults((p) => ({ ...p, certificate_title: e.target.value }))}
            />
          </label>
          <label>
            Default professor name
            <input
              value={defaults.professor_name}
              onChange={(e) => setDefaults((p) => ({ ...p, professor_name: e.target.value }))}
            />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={showDate} onChange={(e) => setShowDate(e.target.checked)} />
            Show date
          </label>
          <label>
            Date string
            <input value={defaults.date} onChange={(e) => setDefaults((p) => ({ ...p, date: e.target.value }))} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={showCourseTitle} onChange={(e) => setShowCourseTitle(e.target.checked)} />
            Show course title
          </label>
          <label>
            Course title string
            <input
              value={defaults.course_title}
              onChange={(e) => setDefaults((p) => ({ ...p, course_title: e.target.value }))}
            />
          </label>

          <h2>Selected element</h2>
          {selectedElement ? (
            <>
              <label>
                Role
                <select
                  value={selectedElement.role}
                  disabled={selectedElement.type !== 'text'}
                  onChange={(e) =>
                    updateElement(selectedElement.id, (el) => ({
                      ...el,
                      role: e.target.value as ElementRole,
                      staticText:
                        e.target.value === 'custom_text'
                          ? el.staticText || 'Custom text'
                          : undefined,
                    }))
                  }
                >
                  {TEXT_ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                X (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={(selectedElement.x * 100).toFixed(2)}
                  onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, x: clampNorm(Number(e.target.value) / 100) }))}
                />
              </label>
              <label>
                Y (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={(selectedElement.y * 100).toFixed(2)}
                  onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, y: clampNorm(Number(e.target.value) / 100) }))}
                />
              </label>
              <label>
                W (%)
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={(selectedElement.w * 100).toFixed(2)}
                  onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, w: clampNorm(Number(e.target.value) / 100) }))}
                />
              </label>
              <label>
                H (%)
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={(selectedElement.h * 100).toFixed(2)}
                  onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, h: clampNorm(Number(e.target.value) / 100) }))}
                />
              </label>
              <label>
                Rotation (deg)
                <input
                  type="number"
                  value={selectedElement.rotation || 0}
                  onChange={(e) =>
                    updateElement(selectedElement.id, (el) => ({ ...el, rotation: Number.isNaN(Number(e.target.value)) ? 0 : Number(e.target.value) }))
                  }
                />
              </label>
              {selectedElement.type === 'text' ? (
                <>
                  {selectedElement.role === 'custom_text' ? (
                    <label>
                      Text content
                      <input
                        value={selectedElement.staticText || ''}
                        onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, staticText: e.target.value }))}
                      />
                    </label>
                  ) : null}
                  <label>
                    Font size
                    <input
                      type="number"
                      value={selectedElement.fontSize || 24}
                      onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, fontSize: Number(e.target.value) || 24 }))}
                    />
                  </label>
                  <label>
                    Font family
                    <input
                      value={selectedElement.fontFamily || 'Helvetica'}
                      onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, fontFamily: e.target.value }))}
                    />
                  </label>
                  <label>
                    Font weight
                    <select
                      value={selectedElement.fontWeight || 'normal'}
                      onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, fontWeight: e.target.value as 'normal' | 'bold' }))}
                    >
                      <option value="normal">Normal</option>
                      <option value="bold">Bold</option>
                    </select>
                  </label>
                  <label>
                    Align
                    <select
                      value={selectedElement.align || 'left'}
                      onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, align: e.target.value as 'left' | 'center' | 'right' }))}
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label>
                    Color
                    <input
                      type="color"
                      value={selectedElement.color || '#000000'}
                      onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, color: e.target.value }))}
                    />
                  </label>
                </>
              ) : (
                <label>
                  Signature fit mode
                  <select
                    value={selectedElement.imageFit || 'contain'}
                    onChange={(e) => updateElement(selectedElement.id, (el) => ({ ...el, imageFit: e.target.value as FitMode }))}
                  >
                    <option value="contain">Contain</option>
                    <option value="cover">Cover</option>
                    <option value="stretch">Stretch</option>
                  </select>
                </label>
              )}
            </>
          ) : (
            <p>No element selected.</p>
          )}

          <h2>Generate</h2>
          <label>
            Upload students CSV
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="action-row">
            <button disabled={busy} onClick={() => void handlePreview()}>
              Preview
            </button>
            <button disabled={busy} onClick={() => void handleGenerate()}>
              Generate all
            </button>
          </div>
          <p className="message">{message}</p>
        </aside>
      </div>
    </div>
  );
}
