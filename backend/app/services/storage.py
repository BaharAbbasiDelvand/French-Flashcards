from datetime import datetime, timezone

from app.config import settings
from app.models import Flashcard

_client = None


def enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_service_key)


def _db():
    global _client
    if _client is None:
        from supabase import create_client

        _client = create_client(settings.supabase_url, settings.supabase_service_key)
    return _client


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _cards_payload(cards: list[Flashcard]) -> list[dict]:
    return [c.model_dump() for c in cards]


def list_decks(user_id: str) -> list[dict]:
    res = (
        _db()
        .table("decks")
        .select("id,name,cards,updated_at")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
    )
    summaries = []
    for row in res.data or []:
        summaries.append(
            {
                "id": row["id"],
                "name": row["name"],
                "count": len(row.get("cards") or []),
                "updated_at": row.get("updated_at"),
            }
        )
    return summaries


def _card_key(card: dict) -> tuple[str, str]:
    return ((card.get("french") or "").strip().lower(), (card.get("english") or "").strip().lower())


def get_deck_by_name(user_id: str, name: str) -> dict | None:
    res = (
        _db()
        .table("decks")
        .select("id,name,cards,updated_at")
        .eq("user_id", user_id)
        .eq("name", name)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def append_cards(user_id: str, name: str, cards: list[Flashcard]) -> dict:
    existing = get_deck_by_name(user_id, name)
    if not existing:
        return create_deck(user_id, name, cards)

    current = existing.get("cards") or []
    seen = {_card_key(c) for c in current}
    additions = [c for c in _cards_payload(cards) if _card_key(c) not in seen]
    merged = current + additions

    res = (
        _db()
        .table("decks")
        .update({"cards": merged, "updated_at": _now()})
        .eq("user_id", user_id)
        .eq("id", existing["id"])
        .execute()
    )
    return res.data[0]


def get_deck(user_id: str, deck_id: str) -> dict | None:
    res = (
        _db()
        .table("decks")
        .select("id,name,cards,updated_at")
        .eq("user_id", user_id)
        .eq("id", deck_id)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def create_deck(user_id: str, name: str, cards: list[Flashcard]) -> dict:
    now = _now()
    res = (
        _db()
        .table("decks")
        .insert(
            {
                "user_id": user_id,
                "name": name,
                "cards": _cards_payload(cards),
                "updated_at": now,
            }
        )
        .execute()
    )
    return res.data[0]


def update_deck(user_id: str, deck_id: str, name: str, cards: list[Flashcard]) -> dict | None:
    res = (
        _db()
        .table("decks")
        .update({"name": name, "cards": _cards_payload(cards), "updated_at": _now()})
        .eq("user_id", user_id)
        .eq("id", deck_id)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def delete_deck(user_id: str, deck_id: str) -> bool:
    res = (
        _db()
        .table("decks")
        .delete()
        .eq("user_id", user_id)
        .eq("id", deck_id)
        .execute()
    )
    return bool(res.data)
