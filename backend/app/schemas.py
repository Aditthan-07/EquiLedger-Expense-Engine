"""Pydantic schemas for EquiLedger REST API."""

from typing import List, Optional
from pydantic import BaseModel, Field

from backend.app.money import SplitMode


EXPENSE_CATEGORIES = (
    "General",
    "Accommodation",
    "Food & Drinks",
    "Transport",
    "Activities",
    "Shopping",
    "Reimbursement",
)


class ParticipantPayload(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=60)
    upi_id: str = Field(default="", max_length=100)


class GroupCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    information: str = Field(default="", max_length=1000)
    participants: List[ParticipantPayload] = Field(..., min_length=1, max_length=30)


class GroupUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    information: str = Field(default="", max_length=1000)
    participants: List[ParticipantPayload] = Field(..., min_length=1, max_length=30)


