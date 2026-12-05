import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-context";
import { CardList } from "./CardList";
import { listDecks, getDeck, updateDeck, type Deck, type Flashcard } from "./api";

const SAVE_DELAY_MS = 800;

export function DecksMode({ onExit }: { onExit: () => void }) {
  const { getToken } = useAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [origins, setOrigins] = useState<string[]>([]);
  const [deckName, setDeckName] = useState("Mes cartes");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("All changes saved");

  const latest = useRef({ decks, cards, origins, deckName });
  latest.current = { decks, cards, origins, deckName };
  const dirty = useRef<Set<string>>(new Set());
  const timer = useRef<number | null>(null);

  function nameFor(deck: Deck): string {
    const { decks, deckName } = latest.current;
    return decks.length === 1 && deckName.trim() ? deckName.trim() : deck.name;
  }

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const summaries = await listDecks(token);
      const full = await Promise.all(summaries.map((s) => getDeck(s.id, token)));
      setDecks(full);
      setCards(full.flatMap((d) => d.cards));
      setOrigins(full.flatMap((d) => d.cards.map(() => d.id)));
      if (full.length === 1) setDeckName(full[0].name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load cards");
    } finally {
      setLoading(false);
    }
  }

  async function flush() {
    timer.current = null;
    const ids = [...dirty.current];
    dirty.current = new Set();
    if (ids.length === 0) return;
    const { decks, cards, origins } = latest.current;
    setStatus("Saving…");
    try {
      const token = await getToken();
      await Promise.all(
        ids.map((id) => {
          const deck = decks.find((d) => d.id === id);
          if (!deck) return Promise.resolve();
          const deckCards = cards.filter((_, i) => origins[i] === id);
          return updateDeck(id, nameFor(deck), deckCards, token);
        })
      );
      setStatus("All changes saved");
    } catch (e) {
      ids.forEach((id) => dirty.current.add(id));
      setStatus(e instanceof Error ? `Save failed: ${e.message}` : "Save failed");
    }
  }

  function schedule(ids: string[]) {
    ids.forEach((id) => dirty.current.add(id));
    setStatus("Saving…");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
  }

  useEffect(() => {
    refresh();
    return () => {
      if (timer.current) {
        window.clearTimeout(timer.current);
        flush();
      }
    };
  }, []);

  function handleChange(next: Flashcard[]) {
    if (next.length !== cards.length) {
      setCards(next);
      return;
    }
    const changed = new Set<string>();
    next.forEach((c, i) => {
      if (c !== cards[i]) changed.add(origins[i]);
    });
    setCards(next);
    if (changed.size > 0) schedule([...changed]);
  }

  function rename(name: string) {
    setDeckName(name);
    if (decks.length === 1) schedule([decks[0].id]);
  }

  async function deleteSaved(_card: Flashcard, index: number) {
    const { decks, cards, origins } = latest.current;
    const id = origins[index];
    const deck = decks.find((d) => d.id === id);
    if (!deck) return;
    const remaining = cards.filter((_, i) => i !== index && origins[i] === id);
    const token = await getToken();
    await updateDeck(id, nameFor(deck), remaining, token);
    setOrigins((o) => o.filter((_, i) => i !== index));
  }

  return (
    <section>
      <button className="back" onClick={onExit}>
        ← Back
      </button>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : cards.length === 0 ? (
        <p className="mode-intro">
          No saved cards yet. Build a deck from your notes or the dictionary, then hit
          <strong> Save</strong> to keep your cards here.
        </p>
      ) : (
        <CardList
          cards={cards}
          onChange={handleChange}
          deckName={deckName}
          setDeckName={rename}
          onRemove={deleteSaved}
          autosaveStatus={status}
        />
      )}
    </section>
  );
}
