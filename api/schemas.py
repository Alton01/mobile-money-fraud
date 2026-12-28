"""Request and response shapes for the API (checked automatically by FastAPI)."""

from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator



#TransactionIn is what the form sends. Literal["TRANSFER", "CASH_OUT"] 
# only accepts those two types, because the models never saw fraud in the other three.
class TransactionIn(BaseModel):
    """A transaction typed into the form. Only transfers and cash-outs are scored."""
    type: Literal["TRANSFER", "CASH_OUT"]
    amount: float = Field(gt=0, le=1e9, description="Amount moved (PaySim units)")
    hour: int = Field(ge=0, le=23, description="Hour of day, 0 = midnight")
    oldbalanceOrg: float = Field(ge=0, le=1e10, description="Sender balance before the payment")
    oldbalanceDest: float = Field(ge=0, le=1e10, description="Recipient balance before the payment")
    dest_prev_count: int = Field(ge=0, le=100_000, description="Payments the recipient received before")
    dest_prev_amount: float = Field(ge=0, le=1e12, description="Total the recipient received before")
    dest_hours_since_last: float = Field(ge=-1, le=744, description="Hours since the recipient last received money (-1 = never)")

    @model_validator(mode="after")
    def history_is_consistent(self):
        # A recipient who has never received money has no total and no "last time"
        if self.dest_prev_count == 0 and (self.dest_prev_amount != 0 or self.dest_hours_since_last != -1):
            raise ValueError("A new recipient (0 earlier payments) must have total 0 and hours since last -1.")
        if self.dest_prev_count > 0 and self.dest_hours_since_last < 0:
            raise ValueError("A recipient with earlier payments needs hours since last of 0 or more.")
        return self


#ScoreRequest wraps one transaction plus the chosen false-alarm cost (default 1,000).
class ScoreRequest(BaseModel):
    transaction: TransactionIn
    review_cost: int = Field(default=1000, description="Cost of one false alarm; must be one of the values in /api/model-info")


#Reason is one "why?" item: the feature, its plain-English label, 
# its value, how much it moved the score, and whether it raised or lowered the risk.
class Reason(BaseModel):
    feature: str
    label: str
    value: float
    impact: float
    direction: Literal["raises", "lowers"]


#ModelResult is one model's verdict: score, threshold (which can be empty, meaning never flag), 
# the flag decision and the reasons. The autoencoder has no SHAP reasons, so its list stays empty.
class ModelResult(BaseModel):
    score: float
    threshold: Optional[float]
    flagged: bool
    reasons: list[Reason] = []


class RuleResult(BaseModel):
    flagged: bool


#ScoreResult is the full answer for one transaction: 
# the computed features plus the FAIR, SMART, autoencoder and rule verdicts. I
class ScoreResult(BaseModel):
    features: dict[str, float]
    fair: ModelResult
    smart: ModelResult
    autoencoder: ModelResult
    rule: RuleResult



#DemoTransaction, DemoItem and DemoResponse describe the live-stream data: each demo transaction (with its true label)
#  next to its scores, plus paging details (total, offset) so the dashboard can fetch them in batches.
#2,000 ready-made transactions built into the app, so users can test the models without typing anything.
#real transactions from the PaySim dataset, taken from the test period, 
# the last part of the month that the models never saw during training. 
# About 300 are fraud and 1,700 genuine, mixed together in time order.
class DemoTransaction(BaseModel):
    id: str
    step: int
    type: str
    amount: float
    hour: int
    oldbalanceOrg: float
    oldbalanceDest: float
    dest_prev_count: int
    dest_prev_amount: float
    dest_hours_since_last: float
    isFraud: int


class DemoItem(BaseModel):
    transaction: DemoTransaction
    result: ScoreResult


class DemoResponse(BaseModel):
    total: int
    offset: int
    review_cost: int
    items: list[DemoItem]