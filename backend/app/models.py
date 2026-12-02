from pydantic import BaseModel, Field, field_validator, model_validator


class RoomChoice(BaseModel):
    room_id: str = Field(min_length=1, max_length=32)


class Period(RoomChoice):
    start: int = Field(ge=0, lt=1440)
    end: int = Field(gt=0, le=1440)

    @model_validator(mode="after")
    def valid_bounds(self):
        if self.start >= self.end:
            raise ValueError("结束时间须晚于开始时间")
        return self


class Occupancy(Period):
    title: str = Field(min_length=1, max_length=100)

    @field_validator("title")
    @classmethod
    def valid_title(cls, value):
        if not value.strip():
            raise ValueError("请填写用途")
        return value.strip()
