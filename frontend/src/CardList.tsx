import { useEffect, useState } from "react";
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
  onRemove?: (card: Flashcard, index: number) => Promise<void>;
  autosaveStatus?: string;
}

function without(set: Set<number>, i: number): Set<number> {
  const next = new Set<number>();
  set.forEach((n) => {
    if (n < i) next.add(n);
    else if (n > i) next.add(n - 1);
  });
  return next;
}

export function CardList({
  cards,
  onChange,
  deckName,
  setDeckName,
  onSaved,
  onRemove,
  autosaveStatus,
}: Props) {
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
  const [dupRows, setDupRows] = useState<Set<number>>(new Set());
  const [removingRow, setRemovingRow] = useState<number | null>(null);
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const autosaving = autosaveStatus !== undefined;
  const canSave = storageEnabled && authEnabled && isAuthenticated && !autosaving;

  function update(i: number, patch: Partial<Flashcard>) {
    onChange(cards.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
    setSavedRows((prev) => {
      const next = new Set(prev);
      next.delete(i);
      return next;
    });
    setDupRows((prev) => {
      const next = new Set(prev);
      next.delete(i);
      return next;
    });
  }

  useEffect(() => {
    if (confirmIndex === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setConfirmIndex(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmIndex]);

  function askRemove(i: number) {
    if (onRemove) setConfirmIndex(i);
    else remove(i);
  }

  function confirmRemove() {
    if (confirmIndex === null) return;
    const i = confirmIndex;
    setConfirmIndex(null);
    remove(i);
  }

  async function remove(i: number) {
    setError(null);
    if (onRemove) {
      setRemovingRow(i);
      try {
        await onRemove(cards[i], i);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Delete failed");
        return;
      } finally {
        setRemovingRow(null);
      }
    }
    onChange(cards.filter((_, idx) => idx !== i));
    setSavedRows((prev) => without(prev, i));
    setDupRows((prev) => without(prev, i));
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
      const dups = new Set(result.duplicate_indexes);
      setDupRows(dups);
      setSavedRows(new Set(cards.map((_, i) => i).filter((i) => !dups.has(i))));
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
        setDupRows((prev) => new Set(prev).add(i));
      } else {
        setSavedRows((prev) => new Set(prev).add(i));
        setDupRows((prev) => {
          const next = new Set(prev);
          next.delete(i);
          return next;
        });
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
          {autosaving && (
            <span
              className={`autosave ${autosaveStatus.startsWith("Save failed") ? "failed" : ""}`}
            >
              {autosaveStatus}
            </span>
          )}
        </div>

        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">⚠ {notice}</p>}

        <div className="card-list">
          {cards.map((card, i) => (
            <div
              className={`card ${canSave ? "can-save" : ""} ${dupRows.has(i) ? "dup" : ""}`}
              key={i}
            >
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
                  className={`save-row ${savedRows.has(i) ? "saved" : ""} ${dupRows.has(i) ? "dup" : ""}`}
                  title={
                    dupRows.has(i)
                      ? "Already saved — not added again"
                      : savedRows.has(i)
                        ? "Saved"
                        : "Save this card"
                  }
                  onClick={() => saveOne(i)}
                  disabled={savingRow === i}
                >
                  {savingRow === i ? "…" : dupRows.has(i) ? "⚠" : savedRows.has(i) ? "✓" : "💾"}
                </button>
              )}
              <button
                className="remove"
                title={onRemove ? "Delete from your saved cards" : "Remove"}
                onClick={() => askRemove(i)}
                disabled={removingRow === i}
              >
                {removingRow === i ? "…" : "×"}
              </button>
            </div>
          ))}
        </div>
      </section>
      {confirmIndex !== null && cards[confirmIndex] && (
        <div className="confirm-backdrop" onClick={() => setConfirmIndex(null)}>
          <div
            className="confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="confirm-title">Delete this card?</h3>
            <div className="confirm-card">
              <span className="confirm-fr">{cards[confirmIndex].french}</span>
              <span className="arrow">→</span>
              <span className="confirm-en">{cards[confirmIndex].english}</span>
            </div>
            <p>
              This permanently removes it from your saved cards. You can't undo this.
            </p>
            <div className="confirm-actions">
              <button className="confirm-cancel" onClick={() => setConfirmIndex(null)} autoFocus>
                Cancel
              </button>
              <button className="confirm-delete" onClick={confirmRemove}>
                Delete card
              </button>
            </div>
          </div>
        </div>
      )}
      {studying && <StudyMode cards={cards} onClose={() => setStudying(false)} />}
      {quizzing && <QuizMode cards={cards} onClose={() => setQuizzing(false)} />}
    </>
  );
}
