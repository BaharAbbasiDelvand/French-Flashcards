import { useState, type ReactNode } from "react";
import { useAuth } from "./auth-context";
import { useConfig } from "./config-context";
import { StudyMode } from "./StudyMode";
import { QuizMode } from "./QuizMode";
import { ConfirmDialog } from "./ConfirmDialog";
import { exportDeck, enrichCards, appendToDeck, type Flashcard } from "./api";

interface Props {
  cards: Flashcard[];
  onChange: (cards: Flashcard[]) => void;
  deckName: string;
  setDeckName: (name: string) => void;
  onSaved?: (id: string) => void;
  readOnly?: boolean;
  hideSave?: boolean;
  removeWarning?: string;
  toolbarExtra?: ReactNode;
}

function without(set: Set<number>, i: number): Set<number> {
  const next = new Set<number>();
  set.forEach((n) => {
    if (n < i) next.add(n);
    else if (n > i) next.add(n - 1);
  });
  return next;
}

function dropIndex(set: Set<number>, i: number): Set<number> {
  const next = new Set(set);
  next.delete(i);
  return next;
}

export function CardList({
  cards,
  onChange,
  deckName,
  setDeckName,
  onSaved,
  readOnly = false,
  hideSave = false,
  removeWarning,
  toolbarExtra,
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
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canSave = storageEnabled && authEnabled && isAuthenticated && !hideSave && !readOnly;

  function update(i: number, patch: Partial<Flashcard>) {
    onChange(cards.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
    setSavedRows((prev) => dropIndex(prev, i));
    setDupRows((prev) => dropIndex(prev, i));
  }

  function remove(i: number) {
    onChange(cards.filter((_, idx) => idx !== i));
    setSavedRows((prev) => without(prev, i));
    setDupRows((prev) => without(prev, i));
  }

  function askRemove(i: number) {
    if (removeWarning) setConfirmIndex(i);
    else remove(i);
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
        setDupRows((prev) => dropIndex(prev, i));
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

  const confirmCard = confirmIndex !== null ? cards[confirmIndex] : undefined;

  return (
    <>
      <section className="results">
        <div className="toolbar">
          <input
            className="deck-name"
            value={deckName}
            readOnly={readOnly}
            onChange={(e) => setDeckName(e.target.value)}
          />
          <span className="count">{cards.length} cards</span>
          {!readOnly && (
            <>
              <label className="bulk">
                <input type="checkbox" checked={bulk} onChange={(e) => setBulk(e.target.checked)} />
                <span className="muted">Fast</span>
              </label>
              <button className="enhance" onClick={enhance} disabled={enhancing}>
                {enhancing ? "Enhancing…" : "✨ Enhance with AI"}
              </button>
            </>
          )}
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
          {toolbarExtra}
        </div>

        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">⚠ {notice}</p>}

        <div className={`card-list ${readOnly ? "readonly" : ""}`}>
          {cards.map((card, i) => (
            <div
              className={`card ${canSave ? "can-save" : ""} ${dupRows.has(i) ? "dup" : ""}`}
              key={i}
            >
              <input
                className="fr"
                value={card.french}
                readOnly={readOnly}
                onChange={(e) => update(i, { french: e.target.value })}
              />
              <span className="arrow">→</span>
              <input
                className="en"
                value={card.english}
                readOnly={readOnly}
                onChange={(e) => update(i, { english: e.target.value })}
              />
              <input
                className="ex"
                placeholder={readOnly ? "" : "example sentence (fr)"}
                value={card.example_fr ?? ""}
                readOnly={readOnly}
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
              {!readOnly && (
                <button
                  className="remove"
                  title={removeWarning ? "Delete card" : "Remove"}
                  onClick={() => askRemove(i)}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
      {confirmIndex !== null && confirmCard && (
        <ConfirmDialog
          title="Delete this card?"
          confirmLabel="Delete card"
          onCancel={() => setConfirmIndex(null)}
          onConfirm={() => {
            setConfirmIndex(null);
            remove(confirmIndex);
          }}
        >
          <div className="confirm-card">
            <span className="confirm-fr">{confirmCard.french}</span>
            <span className="arrow">→</span>
            <span className="confirm-en">{confirmCard.english}</span>
          </div>
          <p>{removeWarning}</p>
        </ConfirmDialog>
      )}
      {studying && <StudyMode cards={cards} onClose={() => setStudying(false)} />}
      {quizzing && <QuizMode cards={cards} onClose={() => setQuizzing(false)} />}
    </>
  );
}
