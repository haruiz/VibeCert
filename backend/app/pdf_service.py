from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path

from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas

from .schemas import LayoutElement, LayoutJson

PAGE_SIZE_POINTS = {
    "A4_LANDSCAPE": landscape(A4),
    "LETTER_LANDSCAPE": landscape(LETTER),
}


def _hex_to_rgb(color: str | None) -> tuple[float, float, float]:
    default = (0.0, 0.0, 0.0)
    if not color:
        return default
    c = color.strip().lstrip("#")
    if len(c) != 6:
        return default
    try:
        r = int(c[0:2], 16) / 255.0
        g = int(c[2:4], 16) / 255.0
        b = int(c[4:6], 16) / 255.0
        return r, g, b
    except ValueError:
        return default


def _fit_rect(img_w: float, img_h: float, box_w: float, box_h: float, mode: str) -> tuple[float, float, float, float]:
    if mode == "stretch":
        return 0.0, 0.0, box_w, box_h

    img_ratio = img_w / img_h
    box_ratio = box_w / box_h

    if (mode == "contain" and img_ratio > box_ratio) or (mode == "cover" and img_ratio < box_ratio):
        draw_w = box_w
        draw_h = box_w / img_ratio
    else:
        draw_h = box_h
        draw_w = box_h * img_ratio

    x = (box_w - draw_w) / 2.0
    y = (box_h - draw_h) / 2.0
    return x, y, draw_w, draw_h


def _font_name(weight: str | None) -> str:
    return "Helvetica-Bold" if weight == "bold" else "Helvetica"


def _sanitize_filename(name: str) -> str:
    base = re.sub(r"\s+", "_", name.strip())
    base = re.sub(r"[^A-Za-z0-9_.-]", "", base)
    base = base[:120] if base else "student"
    return f"{base}_certificate.pdf"


def _draw_background(c: canvas.Canvas, bg_path: Path, page_w: float, page_h: float, fit_mode: str) -> None:
    bg = ImageReader(str(bg_path))
    img_w, img_h = bg.getSize()
    x, y, w, h = _fit_rect(float(img_w), float(img_h), page_w, page_h, fit_mode)
    c.drawImage(bg, x, y, width=w, height=h, mask="auto")


def _draw_text_element(
    c: canvas.Canvas,
    element: LayoutElement,
    page_w: float,
    page_h: float,
    value: str,
) -> None:
    x = element.x * page_w
    y_top = element.y * page_h
    w = element.w * page_w
    h = element.h * page_h
    y_bottom = page_h - y_top - h

    font_size = max(1.0, float(element.fontSize or 32))
    font_name = _font_name(element.fontWeight)
    align = element.align or "left"
    r, g, b = _hex_to_rgb(element.color)

    text_w = pdfmetrics.stringWidth(value, font_name, font_size)
    if align == "center":
        tx = x + (w - text_w) / 2.0
    elif align == "right":
        tx = x + w - text_w
    else:
        tx = x

    tx = max(x, min(tx, x + w - text_w)) if text_w <= w else x
    ty = y_bottom + (h - font_size) / 2.0 + font_size * 0.2

    c.saveState()
    if element.rotation:
        cx = x + (w / 2.0)
        cy = y_bottom + (h / 2.0)
        c.translate(cx, cy)
        c.rotate(-element.rotation)
        c.translate(-cx, -cy)
    c.setFillColorRGB(r, g, b)
    c.setFont(font_name, font_size)
    c.drawString(tx, ty, value)
    c.restoreState()


def _draw_image_element(
    c: canvas.Canvas,
    element: LayoutElement,
    page_w: float,
    page_h: float,
    image_path: Path,
) -> None:
    x = element.x * page_w
    y_top = element.y * page_h
    w = element.w * page_w
    h = element.h * page_h
    y_bottom = page_h - y_top - h

    img = ImageReader(str(image_path))
    img_w, img_h = img.getSize()
    fit = element.imageFit or "contain"
    ix, iy, iw, ih = _fit_rect(float(img_w), float(img_h), w, h, fit)

    c.saveState()
    if element.rotation:
        cx = x + (w / 2.0)
        cy = y_bottom + (h / 2.0)
        c.translate(cx, cy)
        c.rotate(-element.rotation)
        c.translate(-cx, -cy)
    c.drawImage(img, x + ix, y_bottom + iy, width=iw, height=ih, mask="auto")
    c.restoreState()


def render_certificate_pdf(
    layout: LayoutJson,
    background_path: Path,
    signature_path: Path | None,
    values: dict[str, str],
) -> bytes:
    page_w, page_h = PAGE_SIZE_POINTS[layout.page_size]
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(page_w, page_h))

    _draw_background(c, background_path, page_w, page_h, layout.background_fit_mode)

    for el in layout.elements:
        if el.type == "text":
            text_value = el.staticText or "" if el.role == "custom_text" else values.get(el.role, "")
            _draw_text_element(c, el, page_w, page_h, text_value)
        elif el.type == "image" and el.role == "signature" and signature_path:
            _draw_image_element(c, el, page_w, page_h, signature_path)

    c.showPage()
    c.save()
    buf.seek(0)
    return buf.read()


def build_zip(certs: list[tuple[str, bytes]]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for full_name, pdf_bytes in certs:
            zf.writestr(_sanitize_filename(full_name), pdf_bytes)
    out.seek(0)
    return out.read()
