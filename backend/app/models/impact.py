"""Impact report payloads."""

from datetime import date

from pydantic import BaseModel, Field, model_validator


class ImpactOutput(BaseModel):
    value: str | None = None
    label: str = Field(min_length=1)


class ImpactActivity(BaseModel):
    title: str = Field(min_length=1)
    text: str = ""


class ImpactStory(BaseModel):
    title: str = Field(min_length=1)
    nameChanged: bool | None = None
    paragraphs: list[str] = []


class ImpactReportCreate(BaseModel):
    """A report built in PHP Office: the figures are stored as they were when it was saved."""

    title: str = Field(min_length=1)
    funder: str = Field(min_length=1)
    reportType: str = "Half-yearly"
    campaign: str = ""
    periodStart: date
    periodEnd: date
    amountDisbursed: float | None = Field(default=None, ge=0)
    childrenSupported: int = Field(default=0, ge=0)
    summary: str = ""
    highlights: list[str] = []
    activities: list[ImpactActivity] = []
    outputs: list[ImpactOutput] = []
    stories: list[ImpactStory] = []

    @model_validator(mode="after")
    def _period_in_order(self) -> "ImpactReportCreate":
        if self.periodEnd < self.periodStart:
            raise ValueError("The period must end on or after its start date")
        return self
