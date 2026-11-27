from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Category = Literal["refund", "delivery", "product", "payment", "account", "other"]
Status = Literal["open", "in_progress", "awaiting_customer", "escalated", "resolved", "closed"]
Priority = Literal["low", "medium", "high", "urgent"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def strong(cls, v):
        if not (any(c.isalpha() for c in v) and any(c.isdigit() for c in v)):
            raise ValueError("Password must contain letters and numbers")
        return v

    @field_validator("name")
    @classmethod
    def clean_name(cls, v): return " ".join(v.split())


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(ORM):
    id: int
    name: str
    email: str
    role: str
    created_at: datetime


class TokenOut(BaseModel):
    accecc_token: str
    token_type: str = "bearer"
    user: UserOut


class OrderOut(ORM):
    id: int
    order_number: str
    status: str
    item_name: str
    category: str
    total_amount: float
    delivery_date: date | None
    created_at: datetime
    customer_id: int


class RefundOut(ORM):
    id: int
    order_id: int
    order_number: str | None
    ticket_id: int | None
    amount: float
    reason: str
    status: str
    requested_by: int
    reviewed_by: int | None
    review_note: str | None
    transaction_ref: str | None
    created_at: datetime
    reviewed_at: datetime | None


class MessageOut(ORM):
    id: int
    ticket_id: int
    sender_type: str
    content: str
    meta: dict | None
    created_at: datetime


class EscalationOut(ORM):
    id: int
    ticket_id: int
    refund_id: int | None
    summary: str
    priority: str
    assigned_to: int | None
    status: str
    decision: str | None
    internal_note: str | None
    context: list | None
    created_at: datetime
    decided_at: datetime | None
    refund: RefundOut | None = None


class NoteOut(ORM):
    id: int
    ticket_id: int
    author_id: int
    author_name: str | None
    content: str
    created_at: datetime


class TicketOut(ORM):
    id: int
    subject: str
    category: str
    status: str
    priority: str
    order_id: int | None
    order_number: str | None
    customer_id: int
    customer_name: str | None
    created_at: datetime
    updated_at: datetime


class TicketDetail(TicketOut):
    description: str
    customer: UserOut
    order: OrderOut | None
    messages: list[MessageOut]
    refunds: list[RefundOut]
    escalations: list[EscalationOut]
    notes: list[NoteOut] | None = None  # staff only


class TicketCreate(BaseModel):
    category: Category
    subject: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=4000)
    order_id: str | None = Field(default=None, max_length=20)


class TicketUpdate(BaseModel):
    status: Status | None = None
    priority: Priority | None = None


class MessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class RefundCreate(BaseModel):
    order_id: str = Field(min_length=1, max_length=20)
    amount: float | None = Field(default=None, gt=0, le=10_000_000)
    reason: str = Field(min_length=5, max_length=1000)
    ticket_id: int | None = None


class RefundReview(BaseModel):
    decision: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=1000)


class EscalationDecision(BaseModel):
    decision: Literal["approve", "reject", "more_info"]
    note: str | None = Field(default=None, max_length=1000)


class NoteIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)
