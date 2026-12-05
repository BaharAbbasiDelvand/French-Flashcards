import { useEffect, useState } from "react";
import { useAuth } from "./auth-context";
import { CardList } from "./CardList";
import { ConfirmDialog } from "./ConfirmDialog";
import { listDecks, getDeck, updateDeck, type Deck, type Flashcard } from "./api";

interface Snapshot {
  cards: Flashcard[];
  origins: string[];
  deckName: string;
}

const EMPTY: Snapshot = { cards: [], origins: [], deckName: "Mes cartes" };

function cardKey(c: Flashcard): string {
  return `${c.french.trim()}\u0000${c.english.trim()}`;
}

export function DecksMode({ onExit }: { onExit: () => void }) {
  const { getToken } = useAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [saved, setSaved] = useState<Snapshot>(EMPTY);
  const [draft, setDraft] = useState<Snapshot>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDiscard, setPendingDiscard] = useState<"cancel" | "exit" | null>(null);

  const view = editing ? draft : saved;
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(saved);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const summaries = await listDecks(token);
      const full = await Promise.all(summaries.map((s) => getDeck(s.id, token)));
      const snap: Snapshot = {
        cards: full.flatMap((d) => d.cards),
        origins: full.flatMap((d) => d.cards.map(() => d.id)),
        deckName: full.length === 1 ? full[0].name : "Mes cartes",
      };
      setDecks(full);
      setSaved(snap);
      setDraft(snap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load cards");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function handleChange(next: Flashcard[]) {
    setDraft((d) => {
      let origins = d.origins;
      if (next.length === d.cards.length - 1) {
        let removed = next.findIndex((c, i) => c !== d.cards[i]);
        if (removed === -1) removed = next.length;
        origins = d.origins.filter((_, i) => i !== removed);
      }
      return { ...d, cards: next, origins };
    });
  }

  function startEdit() {
    setDraft(saved);
    setError(null);
    setEditing(true);
  }

  function stopEdit() {
    setDraft(saved);
    setError(null);
    setEditing(false);
  }

  function cancelEdit() {
    if (dirty) setPendingDiscard("cancel");
    else stopEdit();
  }

  function goBack() {
    if (dirty) setPendingDiscard("exit");
    else onExit();
  }

  function validate(): string | null {
    if (draft.cards.some((c) => !c.french.trim() || !c.english.trim())) {
      return "Every card needs both a French word and a meaning.";
    }
    for (const deck of decks) {
      const seen = new Set<string>();
      for (let i = 0; i < draft.cards.length; i++) {
        if (draft.origins[i] !== deck.id) continue;
        const card = draft.cards[i];
        const key = cardKey(card);
        if (seen.has(key)) {
          return `"${card.french.trim()} → ${card.english.trim()}" is in the deck twice. Change or delete one before saving.`;
        }
        seen.add(key);
      }
    }
    return null;
  }

  async function saveChanges() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const token = await getToken();
      const typedName = draft.deckName.trim();
      const updated = await Promise.all(
        decks.map((deck) => {
          const after = draft.cards.filter((_, i) => draft.origins[i] === deck.id);
          const before = saved.cards.filter((_, i) => saved.origins[i] === deck.id);
          const name = decks.length === 1 && typedName ? typedName : deck.name;
          if (name === deck.name && JSON.stringify(after) === JSON.stringify(before)) {
            return Promise.resolve(deck);
          }
          return updateDeck(deck.id, name, after, token);
        })
      );
      const next: Snapshot = {
        ...draft,
        deckName: decks.length === 1 && typedName ? typedName : saved.deckName,
      };
      setDecks(updated);
      setSaved(next);
      setDraft(next);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const toolbarExtra = editing ? (
    <>
      <button className="edit-save" onClick={saveChanges} disabled={saving || !dirty}>
        {saving ? "Saving…" : "Save changes"}
      </button>
      <button className="edit-cancel" onClick={cancelEdit} disabled={saving}>
        Cancel
      </button>
    </>
  ) : (
    <button className="edit-btn" onClick={startEdit}>
      ✎ Edit
    </button>
  );

  return (
    <section>
      <button className="back" onClick={goBack}>
        ← Back
      </button>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : saved.cards.length === 0 && !editing ? (
        <p className="mode-intro">
          No saved cards yet. Build a deck from your notes or the dictionary, then hit
          <strong> Save</strong> to keep your cards here.
        </p>
      ) : (
        <>
          {editing && (
            <p className="edit-banner">
              ✎ Editing — nothing is saved until you click <strong>Save changes</strong>.
            </p>
          )}
          <CardList
            cards={view.cards}
            onChange={handleChange}
            deckName={view.deckName}
            setDeckName={(name) => setDraft((d) => ({ ...d, deckName: name }))}
            readOnly={!editing}
            hideSave
            removeWarning="It'll be permanently removed from your saved cards when you click Save changes."
            toolbarExtra={toolbarExtra}
          />
        </>
      )}
      {pendingDiscard && (
        <ConfirmDialog
          title="Discard your changes?"
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onCancel={() => setPendingDiscard(null)}
          onConfirm={() => {
            const leaving = pendingDiscard === "exit";
            setPendingDiscard(null);
            stopEdit();
            if (leaving) onExit();
          }}
        >
          <p>Everything you changed since you clicked Edit will be lost.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
