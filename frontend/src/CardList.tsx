import { useState } from "react";
import { useAuth } from "./auth-context";
import { useConfig } from "./config-context";
import { StudyMode } from "./StudyMode";
import { QuizMode } from "./QuizMode";
import { exportDeck, enrichCards, appendToDeck, type Flashcard } from "./api";

interface Props {
  cards: Flashcard[];
  onChange: (cards: Flashcard[]) => void;
  deckName: string;
  setDeckName: (name: string) => void;
  deckId?: string;
  onSaved?: (id: string) => void;
}

export function CardList({ cards, onChange, deckName, setDeckName, onSaved }: Props) {
  const { getToken, isAuthenticated } = useAuth();
  const { storageEnabled, authEnabled } = useConfig();
  const [bulk, setBulk] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [studying, setStudying] = useState(false);
  const [quizzing, setQuizzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [savingRow, setSavingRow] = useState<number | null>(null);
  const [savedRows, setSavedRows] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canSave = storageEnabled && authEnabled && isAuthenticated;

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

  async function saveAll() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getToken();
      const result = await appendToDeck(deckName, cards, token);
      onSaved?.(result.deck.id);
      setSavedRows(new Set(cards.map((_, i) => i)));
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
      if (result.skipped > 0) {
        setNotice(
          `${result.skipped} duplicate ${result.skipped === 1 ? "card was" : "cards were"} already in "${deckName}" and ${result.skipped === 1 ? "wasn't" : "weren't"} added again.`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function saveOne(i: number) {
    setSavingRow(i);
    setError(null);
    setNotice(null);
    try {
      const token = await getToken();
      const card = cards[i];
      const result = await appendToDeck(deckName, [card], token);
      onSaved?.(result.deck.id);
      if (result.skipped > 0) {
        setNotice(`"${card.french} → ${card.english}" is already in "${deckName}" — not saved again.`);
      } else {
        setSavedRows((prev) => new Set(prev).add(i));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingRow(null);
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
          {canSave && (
            <button className="save-btn" onClick={saveAll} disabled={saving}>
              {saving ? "Saving…" : justSaved ? "Saved ✓" : "💾 Save all"}
            </button>
          )}
          <button className="export" onClick={handleExport}>
            Export .apkg
          </button>
        </div>

        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">⚠ {notice}</p>}

        <div className="card-list">
          {cards.map((card, i) => (
            <div className={`card ${canSave ? "can-save" : ""}`} key={i}>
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
              {canSave && (
                <button
                  className={`save-row ${savedRows.has(i) ? "saved" : ""}`}
                  title={savedRows.has(i) ? "Saved" : "Save this card"}
                  onClick={() => saveOne(i)}
                  disabled={savingRow === i}
                >
                  {savingRow === i ? "…" : savedRows.has(i) ? "✓" : "💾"}
                </button>
              )}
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
