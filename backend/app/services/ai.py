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


QUIZ_PROMPT = (
    "You write multiple-choice quiz options for a learner of French. For each numbered "
    "question you get a prompt word and its correct answer. Write exactly 3 wrong answers "
    "in the same language as the correct answer. Make them tempting: the same part of "
    "speech and the same form as the correct answer (keep articles, gender, number, tense "
    "and capitalisation consistent with it), similar in length, and drawn from the same "
    "topic, look-alike words, false friends or common learner confusions. Every wrong "
    "answer must be clearly incorrect: never a synonym, alternative translation or "
    "spelling variant of the correct answer, and never a repeat of another option."
)


class _GemChoices(BaseModel):
    distractors: list[str]


def _clean(options: list[str], answer: str) -> list[str]:
    seen = {answer.strip().casefold()}
    out: list[str] = []
    for option in options:
        text = option.strip()
        key = text.casefold()
        if text and key not in seen:
            seen.add(key)
            out.append(text)
    return out[:3]


def quiz_choices(items: list[tuple[str, str, bool]]) -> list[list[str]]:
    lines = []
    for n, (prompt, answer, ask_french) in enumerate(items, 1):
        direction = "French → English" if ask_french else "English → French"
        lines.append(f'{n}. ({direction}) prompt: "{prompt}" — correct answer: "{answer}"')
    response = client.models.generate_content(
        model=settings.model_bulk,
        contents=[
            "Return one entry per question, in the same order.\n\n" + "\n".join(lines)
        ],
        config=types.GenerateContentConfig(
            system_instruction=QUIZ_PROMPT,
            response_mime_type="application/json",
            response_schema=list[_GemChoices],
        ),
    )
    parsed = response.parsed or []
    return [
        _clean(parsed[i].distractors, answer) if i < len(parsed) else []
        for i, (_, answer, _) in enumerate(items)
    ]


def enrich_cards(cards: list[Flashcard], bulk: bool = False) -> list[Flashcard]:
    pairs = "\n".join(f"- {c.french} = {c.english}" for c in cards)
    prompt = (
        "Here is a list of French words with their English meanings. Return one flashcard "
        "per entry, in the same order, keeping the given French and English exactly as "
        "provided. For each, add a natural French example sentence with its English "
        "translation, the part of speech, and the gender for nouns.\n\n" + pairs
    )
    return _run(_model(bulk), [prompt])
