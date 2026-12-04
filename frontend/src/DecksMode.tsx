import { useEffect, useState } from "react";
import { useAuth } from "./auth-context";
import { CardList } from "./CardList";
import {
  listDecks,
  getDeck,
  deleteDeck,
  type DeckSummary,
  type Flashcard,
} from "./api";

interface OpenState {
  id: string;
  name: string;
  cards: Flashcard[];
}

export function DecksMode({ onExit }: { onExit: () => void }) {
  const { getToken } = useAuth();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenState | null>(null);
  const [deckName, setDeckName] = useState("");

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      setDecks(await listDecks(token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load decks");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function openDeck(id: string) {
    setError(null);
    try {
      const token = await getToken();
      const deck = await getDeck(id, token);
      setOpen({ id: deck.id, name: deck.name, cards: deck.cards });
      setDeckName(deck.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open deck");
    }
  }

  async function removeDeck(id: string) {
    setError(null);
    try {
      const token = await getToken();
      await deleteDeck(id, token);
      setDecks((list) => list.filter((d) => d.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete deck");
    }
  }

  if (open) {
    return (
      <section>
        <button className="back" onClick={() => { setOpen(null); refresh(); }}>
          ← Mes paquets
        </button>
        <CardList
          cards={open.cards}
          onChange={(cards) => setOpen({ ...open, cards })}
          deckName={deckName}
          setDeckName={setDeckName}
          deckId={open.id}
        />
      </section>
    );
  }

  return (
    <section>
      <button className="back" onClick={onExit}>
        ← Back
      </button>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : decks.length === 0 ? (
        <p className="mode-intro">
          No saved decks yet. Build a deck from your notes or the dictionary, then hit
          <strong> Save deck</strong> to keep it here.
        </p>
      ) : (
        <div className="deck-grid">
          {decks.map((d) => (
            <div className="deck-row" key={d.id}>
              <button className="deck-open" onClick={() => openDeck(d.id)}>
                <span className="deck-row-name">{d.name}</span>
                <span className="deck-row-count">{d.count} cards</span>
              </button>
              <button className="deck-del" title="Delete deck" onClick={() => removeDeck(d.id)}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
