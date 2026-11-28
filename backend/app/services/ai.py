from google import genai
from google.genai import types
from pydantic import BaseModel

from app.config import settings
from app.models import Flashcard

client = genai.Client(api_key=settings.gemini_api_key)

SYSTEM_PROMPT = (
    "You are a French-language tutor that turns a learner's notes into high-quality "
    "spaced-repetition flashcards. Read the provided notes (which may be transcribed "
    "from handwriting or a PDF) and extract the French vocabulary, expressions and "
    "grammar points worth memorising. For each card: put the French on one side and a "
    "natural English translation on the other; add a short example sentence in French "
    "with its English translation; for nouns set gender to 'm', 'f' or 'm/f'; for verbs "
    "note the infinitive in part_of_speech. Skip anything not useful to drill. Never "
    "invent vocabulary that is not supported by the notes."
)


class _GemCard(BaseModel):
    french: str
    english: str
    example_fr: str | None = None
    example_en: str | None = None
    part_of_speech: str | None = None
    gender: str | None = None
    notes: str | None = None
    tags: list[str] = []


def _model(bulk: bool) -> str:
    return settings.model_bulk if bulk else settings.model_quality


def _to_parts(contents: list) -> list:
    parts: list = []
    for item in contents:
        if isinstance(item, tuple) and item and item[0] == "image":
            _, data, mime = item
            parts.append(types.Part.from_bytes(data=data, mime_type=mime))
        else:
            parts.append(item)
    return parts


def _coerce(card: _GemCard) -> Flashcard:
    gender = card.gender if card.gender in ("m", "f", "m/f") else None
    return Flashcard(
        french=card.french,
        english=card.english,
        example_fr=card.example_fr,
        example_en=card.example_en,
        part_of_speech=card.part_of_speech,
        gender=gender,
        notes=card.notes,
        tags=card.tags,
    )


def _run(model: str, contents: list) -> list[Flashcard]:
    response = client.models.generate_content(
        model=model,
        contents=_to_parts(contents),
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=list[_GemCard],
        ),
    )
    parsed = response.parsed or []
    return [_coerce(c) for c in parsed]


def generate_cards(contents: list, bulk: bool = False) -> list[Flashcard]:
    return _run(_model(bulk), contents)


def enrich_cards(cards: list[Flashcard], bulk: bool = False) -> list[Flashcard]:
    pairs = "\n".join(f"- {c.french} = {c.english}" for c in cards)
    prompt = (
        "Here is a list of French words with their English meanings. Return one flashcard "
        "per entry, in the same order, keeping the given French and English exactly as "
        "provided. For each, add a natural French example sentence with its English "
        "translation, the part of speech, and the gender for nouns.\n\n" + pairs
    )
    return _run(_model(bulk), [prompt])
