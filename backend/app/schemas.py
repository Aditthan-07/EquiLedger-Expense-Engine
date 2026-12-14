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


class SplitInput(BaseModel):
    participant_id: str = Field(..., min_length=1)
    weight: float = Field(default=1.0, ge=0.0)


class ExpenseCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    expense_date: str = Field(..., min_length=10, max_length=10)
    amount_minor: int = Field(..., gt=0)
    category: str = Field(default="General", min_length=1, max_length=40)
    paid_by_id: str = Field(..., min_length=1)
    split_mode: SplitMode = SplitMode.EVENLY
    is_reimbursement: bool = False
    recurrence: str = Field(default="none", pattern="^(none|weekly|monthly)$")
    notes: str = Field(default="", max_length=500)
    splits: List[SplitInput] = Field(..., min_length=1)


class ExpenseUpdate(ExpenseCreate):
    """Payload for updating an existing expense."""


class SettleTransferRequest(BaseModel):
    from_id: str = Field(..., min_length=1)
    to_id: str = Field(..., min_length=1)
    amount_minor: int = Field(..., gt=0)
    expense_date: Optional[str] = None
    notes: str = Field(default="Settled via EquiLedger", max_length=200)


class ImportedGroupMeta(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    information: str = Field(default="", max_length=1000)
    participants: List[ParticipantPayload] = Field(..., min_length=1, max_length=30)


class ImportedExpenseItem(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    expense_date: str = Field(..., min_length=10, max_length=10)
    amount_minor: int = Field(..., gt=0)
    category: str = Field(default="General", min_length=1, max_length=40)
    paid_by_id: str = Field(..., min_length=1)
    split_mode: SplitMode = SplitMode.EVENLY
    is_reimbursement: bool = False
    recurrence: str = Field(default="none", pattern="^(none|weekly|monthly)$")
    notes: str = Field(default="", max_length=500)
    splits: List[SplitInput] = Field(..., min_length=1)


class GroupImportRequest(BaseModel):
    group: ImportedGroupMeta
    expenses: List[ImportedExpenseItem] = Field(default_factory=list)
