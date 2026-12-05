from pydantic import BaseModel
from typing import Literal


class Flashcard(BaseModel):
    french: str
    english: str
    example_fr: str | None = None
    example_en: str | None = None
    part_of_speech: str | None = None
    gender: Literal["m", "f", "m/f", None] = None
    notes: str | None = None
    tags: list[str] = []


class GenerateResponse(BaseModel):
    source_text: str
    cards: list[Flashcard]


class ExportRequest(BaseModel):
    deck_name: str = "French from Notes"
    cards: list[Flashcard]


class EnrichRequest(BaseModel):
    cards: list[Flashcard]
    bulk: bool = False


class DeckSummary(BaseModel):
    id: str
    name: str
    count: int
    updated_at: str | None = None


class Deck(BaseModel):
    id: str
    name: str
    cards: list[Flashcard]
    updated_at: str | None = None


class DeckWrite(BaseModel):
    name: str = "My deck"
    cards: list[Flashcard]


class QuizItem(BaseModel):
    prompt: str
    answer: str
    ask_french: bool


class QuizChoicesRequest(BaseModel):
    items: list[QuizItem]


class QuizChoices(BaseModel):
    distractors: list[str]


class DuplicateInfo(BaseModel):
    french: str
    english: str


class AppendResult(BaseModel):
    deck: Deck
    added: int
    skipped: int
    duplicates: list[DuplicateInfo]
    duplicate_indexes: list[int]
