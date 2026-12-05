from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool

from app.models import AppendResult, CardKey, Deck, DeckSummary, DeckWrite
from app.services import storage
from app.auth import require_user_id

router = APIRouter(prefix="/api/decks", tags=["decks"])


def _guard():
    if not storage.enabled():
        raise HTTPException(503, "Deck storage is not configured on the server.")


@router.get("", response_model=list[DeckSummary])
async def list_decks(uid: str = Depends(require_user_id)):
    _guard()
    return await run_in_threadpool(storage.list_decks, uid)


@router.get("/{deck_id}", response_model=Deck)
async def get_deck(deck_id: str, uid: str = Depends(require_user_id)):
    _guard()
    deck = await run_in_threadpool(storage.get_deck, uid, deck_id)
    if not deck:
        raise HTTPException(404, "Deck not found.")
    return deck


@router.post("", response_model=Deck)
async def create_deck(req: DeckWrite, uid: str = Depends(require_user_id)):
    _guard()
    return await run_in_threadpool(storage.create_deck, uid, req.name, req.cards)


@router.post("/append", response_model=AppendResult)
async def append(req: DeckWrite, uid: str = Depends(require_user_id)):
    _guard()
    if not req.cards:
        raise HTTPException(400, "No cards to save.")
    return await run_in_threadpool(storage.append_cards, uid, req.name, req.cards)


@router.post("/remove-card")
async def remove_card(req: CardKey, uid: str = Depends(require_user_id)):
    _guard()
    removed = await run_in_threadpool(storage.remove_card, uid, req.french, req.english)
    return {"removed": removed}


@router.put("/{deck_id}", response_model=Deck)
async def update_deck(deck_id: str, req: DeckWrite, uid: str = Depends(require_user_id)):
    _guard()
    deck = await run_in_threadpool(storage.update_deck, uid, deck_id, req.name, req.cards)
    if not deck:
        raise HTTPException(404, "Deck not found.")
    return deck


@router.delete("/{deck_id}")
async def delete_deck(deck_id: str, uid: str = Depends(require_user_id)):
    _guard()
    ok = await run_in_threadpool(storage.delete_deck, uid, deck_id)
    if not ok:
        raise HTTPException(404, "Deck not found.")
    return {"deleted": deck_id}
