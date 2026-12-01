import { useState } from "react";
import { useAuth } from "./auth-context";
import { useConfig } from "./config-context";
import { StudyMode } from "./StudyMode";
import { QuizMode } from "./QuizMode";
import { exportDeck, enrichCards, saveDeck, updateDeck, type Flashcard } from "./api";

interface Props {
  cards: Flashcard[];
  onChange: (cards: Flashcard[]) => void;
  deckName: string;
  setDeckName: (name: string) => void;
  deckId?: string;
  onSaved?: (id: string) => void;
}

export function CardList({ cards, onChange, deckName, setDeckName, deckId, onSaved }: Props) {
  const { getToken, isAuthenticated } = useAuth();
  const { storageEnabled, authEnabled } = useConfig();
  const [bulk, setBulk] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [studying, setStudying] = useState(false);
  const [quizzing, setQuizzing] = useState(false);
  const [savedId, setSavedId] = useState<string | undefined>(deckId);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(i: number, patch: Partial<Flashcard>) {
    onChange(cards.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  }

  function remove(i: number) {
    onChange(cards.filter((_, idx) => idx !== i));
  }

  async function enhance() {
    setEnhancing(true);
    setError(null);
    try {
      const token = await getToken();
      onChange(await enrichCards(cards, bulk, token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enrichment failed");
    } finally {
      setEnhancing(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const token = await getToken();
      if (savedId) {
        await updateDeck(savedId, deckName, cards, token);
      } else {
        const deck = await saveDeck(deckName, cards, token);
        setSavedId(deck.id);
        onSaved?.(deck.id);
      }
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleExport() {
    setError(null);
    try {
      const token = await getToken();
      await exportDeck(deckName, cards, token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    }
  }

  return (
    <>
    <section className="results">
      <div className="toolbar">
        <input
          className="deck-name"
          value={deckName}
          onChange={(e) => setDeckName(e.target.value)}
        />
        <span className="count">{cards.length} cards</span>
        <label className="bulk">
          <input type="checkbox" checked={bulk} onChange={(e) => setBulk(e.target.checked)} />
          <span className="muted">Fast</span>
        </label>
        <button className="enhance" onClick={enhance} disabled={enhancing}>
          {enhancing ? "Enhancing…" : "✨ Enhance with AI"}
        </button>
        <button className="study-btn" onClick={() => setStudying(true)}>
          ▶ Study
        </button>
        <button className="quiz-btn" onClick={() => setQuizzing(true)}>
          ❓ Quiz
        </button>
        {storageEnabled && authEnabled && isAuthenticated && (
          <button className="save-btn" onClick={save} disabled={saving}>
            {saving ? "Saving…" : justSaved ? "Saved ✓" : savedId ? "Update deck" : "💾 Save deck"}
          </button>
        )}
        <button className="export" onClick={handleExport}>
          Export .apkg
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="card-list">
        {cards.map((card, i) => (
          <div className="card" key={i}>
            <input
              className="fr"
              value={card.french}
              onChange={(e) => update(i, { french: e.target.value })}
            />
            <span className="arrow">→</span>
            <input
              className="en"
              value={card.english}
              onChange={(e) => update(i, { english: e.target.value })}
            />
            <input
              className="ex"
              placeholder="example sentence (fr)"
              value={card.example_fr ?? ""}
              onChange={(e) => update(i, { example_fr: e.target.value })}
            />
            <button className="remove" title="Remove" onClick={() => remove(i)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </section>
    {studying && <StudyMode cards={cards} onClose={() => setStudying(false)} />}
    {quizzing && <QuizMode cards={cards} onClose={() => setQuizzing(false)} />}
    </>
  );
}
