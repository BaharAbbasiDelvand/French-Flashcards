import { useState, type ReactNode } from "react";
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
  onSaved?: (id: string) => void;
  readOnly?: boolean;
  hideSave?: boolean;
  toolbarExtra?: ReactNode;
  originals?: Flashcard[];
  deleted?: boolean[];
  onMarkDeleted?: (i: number) => void;
  onRestore?: (i: number) => void;
  deckNameChanged?: boolean;
}

type Field = Exclude<keyof Flashcard, "tags">;

const FIELDS: Field[] = [
  "french",
  "english",
  "example_fr",
  "example_en",
  "part_of_speech",
  "gender",
  "notes",
];

function norm(value: string | null | undefined): string {
  return value ?? "";
}

function fieldChanged(a: Flashcard, b: Flashcard, field: Field): boolean {
  return norm(a[field]) !== norm(b[field]);
}

export function sameCard(a: Flashcard, b: Flashcard): boolean {
  return (
    FIELDS.every((f) => !fieldChanged(a, b, f)) &&
    (a.tags ?? []).join("\u0000") === (b.tags ?? []).join("\u0000")
  );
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
  toolbarExtra,
  originals,
  deleted,
  onMarkDeleted,
  onRestore,
  deckNameChanged = false,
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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canSave = storageEnabled && authEnabled && isAuthenticated && !hideSave && !readOnly;
  const tracked = originals !== undefined;
  const isDeleted = (i: number) => deleted?.[i] ?? false;
  const liveIndexes = cards.map((_, i) => i).filter((i) => !isDeleted(i));
  const liveCards = liveIndexes.map((i) => cards[i]);

  function update(i: number, patch: Partial<Flashcard>) {
    onChange(cards.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
    setSavedRows((prev) => dropIndex(prev, i));
    setDupRows((prev) => dropIndex(prev, i));
  }

  function remove(i: number) {
    if (onMarkDeleted) {
      onMarkDeleted(i);
      return;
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
      const enriched = await enrichCards(liveCards, bulk, token);
      const next = [...cards];
      liveIndexes.forEach((i, k) => {
        if (enriched[k]) next[i] = enriched[k];
      });
      onChange(next);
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
      await exportDeck(deckName, liveCards, token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    }
  }

  return (
    <>
      <section className="results">
        <div className="toolbar">
          <input
            className={`deck-name ${deckNameChanged ? "changed" : ""}`}
            value={deckName}
            readOnly={readOnly}
            onChange={(e) => setDeckName(e.target.value)}
          />
          <span className="count">{liveCards.length} cards</span>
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
          {cards.map((card, i) => {
            const original = originals?.[i];
            const gone = isDeleted(i);
            const changed = (field: Field) =>
              !gone && original !== undefined && fieldChanged(card, original, field);
            const edited = !gone && original !== undefined && !sameCard(card, original);
            const rowClass = [
              "card",
              canSave || (tracked && !readOnly) ? "can-save" : "",
              dupRows.has(i) ? "dup" : "",
              edited ? "edited" : "",
              gone ? "deleted" : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <div className={rowClass} key={i}>
                <input
                  className={`fr ${changed("french") ? "changed" : ""}`}
                  value={card.french}
                  readOnly={readOnly || gone}
                  onChange={(e) => update(i, { french: e.target.value })}
                />
                <span className="arrow">→</span>
                <input
                  className={`en ${changed("english") ? "changed" : ""}`}
                  value={card.english}
                  readOnly={readOnly || gone}
                  onChange={(e) => update(i, { english: e.target.value })}
                />
                <input
                  className={`ex ${changed("example_fr") ? "changed" : ""}`}
                  placeholder={readOnly || gone ? "" : "example sentence (fr)"}
                  value={card.example_fr ?? ""}
                  readOnly={readOnly || gone}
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
                {tracked && !readOnly && (
                  edited || gone ? (
                    <button
                      className="restore-row"
                      title={gone ? "Undo delete" : "Restore saved version"}
                      onClick={() => onRestore?.(i)}
                    >
                      ↺
                    </button>
                  ) : (
                    <span />
                  )
                )}
                {!readOnly &&
                  (gone ? (
                    <span className="deleted-tag">deleted</span>
                  ) : (
                    <button
                      className="remove"
                      title={onMarkDeleted ? "Mark for deletion" : "Remove"}
                      onClick={() => remove(i)}
                    >
                      ×
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </section>
      {studying && <StudyMode cards={liveCards} onClose={() => setStudying(false)} />}
      {quizzing && <QuizMode cards={liveCards} onClose={() => setQuizzing(false)} />}
    </>
  );
}
