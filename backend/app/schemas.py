from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


PageSize = Literal["A4_LANDSCAPE", "LETTER_LANDSCAPE"]
FitMode = Literal["contain", "cover", "stretch"]
ElementType = Literal["text", "image"]
ElementRole = Literal[
    "student_name",
    "professor_name",
    "certificate_title",
    "signature",
    "date",
    "course_title",
    "custom_text",
]
Align = Literal["left", "center", "right"]


class LayoutElement(BaseModel):
    id: str
    type: ElementType
    role: ElementRole
    x: float = Field(ge=0.0, le=1.0)
    y: float = Field(ge=0.0, le=1.0)
    w: float = Field(gt=0.0, le=1.0)
    h: float = Field(gt=0.0, le=1.0)
    rotation: float = 0.0
    fontSize: float | None = None
    fontFamily: str | None = None
    fontWeight: Literal["normal", "bold"] | None = "normal"
    align: Align | None = "left"
    color: str | None = "#000000"
    imageFit: FitMode | None = "contain"
    staticText: str | None = None


class LayoutJson(BaseModel):
    page_size: PageSize
    background_fit_mode: FitMode
    units: Literal["normalized"] = "normalized"
    elements: list[LayoutElement]


class PreviewRequest(BaseModel):
    layout_json: LayoutJson
    background_asset_id: str
    signature_asset_id: str | None = None
    sample_values: dict[str, str] = Field(default_factory=dict)
    defaults: dict[str, str] = Field(default_factory=dict)


class UploadResponse(BaseModel):
    asset_id: str
    url: str
