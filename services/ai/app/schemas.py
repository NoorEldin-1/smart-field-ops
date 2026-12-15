from typing import Literal

from pydantic import BaseModel, Field

Trade = Literal["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"]
Priority = Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"]
Template = Literal["FORM_ELECTRICAL_V1", "FORM_HVAC_V1", "FORM_PLUMBING_V1", "FORM_GENERAL_V1"]

TEMPLATE_FOR: dict[str, str] = {
    "ELECTRICAL": "FORM_ELECTRICAL_V1",
    "HVAC": "FORM_HVAC_V1",
    "PLUMBING": "FORM_PLUMBING_V1",
    "GENERAL": "FORM_GENERAL_V1",
}


class PredictedPart(BaseModel):
    search: str = Field(min_length=2)
    category: Trade
    quantity: int = Field(ge=1, le=50)
    reason: str


class TriageForm(BaseModel):
    template: Template
    fields: dict[str, str | bool | list[str]]


class Step(BaseModel):
    name: str
    ms: int


class TriageResult(BaseModel):
    """Same contract as packages/shared/src/triage.ts."""

    language: str
    titleEn: str
    titleAr: str
    descriptionEn: str
    descriptionAr: str
    category: Trade
    priority: Priority
    confidence: float = Field(ge=0, le=1)
    form: TriageForm
    parts: list[PredictedPart] = Field(max_length=8)
    source: Literal["ai", "rules"]
    reason: str | None = None
    steps: list[Step] | None = None
