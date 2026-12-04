import { useEffect, useState } from "react";
import { useAuth } from "./auth-context";
import { CardList } from "./CardList";
import { listDecks, getDeck, type Flashcard } from "./api";

export function DecksMode({ onExit }: { onExit: () => void }) {
  const { getToken } = useAuth();
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [deckName, setDeckName] = useState("Mes cartes");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const summaries = await listDecks(token);
      const decks = await Promise.all(summaries.map((s) => getDeck(s.id, token)));
      setCards(decks.flatMap((d) => d.cards));
      if (decks.length === 1) setDeckName(decks[0].name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load cards");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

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
          onChange={setCards}
          deckName={deckName}
          setDeckName={setDeckName}
        />
      )}
    </section>
  );
}
