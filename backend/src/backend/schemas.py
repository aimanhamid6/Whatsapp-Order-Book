from pydantic import BaseModel, Field, field_validator


class CandidateItemPayload(BaseModel):
    product_name: str = Field(min_length=1, max_length=255)
    quantity: str | None = Field(default=None, max_length=80)
    unit: str | None = Field(default=None, max_length=80)
    unit_price_minor: int | None = Field(default=None, ge=0)
    line_total_minor: int | None = Field(default=None, ge=0)
    notes: str | None = None


class CandidatePayload(BaseModel):
    customer_name: str | None = Field(default=None, max_length=255)
    customer_phone: str | None = Field(default=None, max_length=40)
    ordered_at: str | None = Field(default=None, max_length=40)
    currency: str = Field(default="PKR", min_length=3, max_length=3)
    items: list[CandidateItemPayload] = Field(min_length=1)
    stated_total_minor: int | None = Field(default=None, ge=0)
    delivery_address: str | None = None
    notes: str | None = None

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        value = value.upper()
        if not value.isalpha():
            raise ValueError("Currency must be a three-letter code.")
        return value
