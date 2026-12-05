import { useEffect, useState } from "react";
import { useAuth } from "./auth-context";
import { CardList, sameCard } from "./CardList";
import { ConfirmDialog } from "./ConfirmDialog";
import { listDecks, getDeck, updateDeck, type Deck, type Flashcard } from "./api";

interface Base {
  cards: Flashcard[];
  origins: string[];
  deckName: string;
}

interface Draft {
  cards: Flashcard[];
  deleted: boolean[];
  deckName: string;
}

const EMPTY_BASE: Base = { cards: [], origins: [], deckName: "Mes cartes" };

function draftFrom(base: Base): Draft {
  return { cards: base.cards, deleted: base.cards.map(() => false), deckName: base.deckName };
}

function cardKey(c: Flashcard): string {
  return `${c.french.trim()}\u0000${c.english.trim()}`;
}

export function DecksMode({ onExit }: { onExit: () => void }) {
  const { getToken } = useAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [base, setBase] = useState<Base>(EMPTY_BASE);
  const [draft, setDraft] = useState<Draft>(draftFrom(EMPTY_BASE));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDiscard, setPendingDiscard] = useState<"cancel" | "exit" | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);

  const singleDeck = decks.length === 1;
  const editedCount = editing
    ? draft.cards.filter((c, i) => !draft.deleted[i] && !sameCard(c, base.cards[i])).length
    : 0;
  const deletedCount = editing ? draft.deleted.filter(Boolean).length : 0;
  const nameChanged =
    editing && singleDeck && draft.deckName.trim() !== "" && draft.deckName.trim() !== base.deckName;
  const dirty = editedCount > 0 || deletedCount > 0 || nameChanged;

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const summaries = await listDecks(token);
      const full = await Promise.all(summaries.map((s) => getDeck(s.id, token)));
      const next: Base = {
        cards: full.flatMap((d) => d.cards),
        origins: full.flatMap((d) => d.cards.map(() => d.id)),
        deckName: full.length === 1 ? full[0].name : "Mes cartes",
      };
      setDecks(full);
      setBase(next);
      setDraft(draftFrom(next));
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
    setDraft((d) => ({ ...d, cards: next }));
  }

  function markDeleted(i: number) {
    setDraft((d) => ({ ...d, deleted: d.deleted.map((x, idx) => (idx === i ? true : x)) }));
  }

  function restore(i: number) {
    setDraft((d) => ({
      ...d,
      cards: d.cards.map((c, idx) => (idx === i ? base.cards[i] : c)),
      deleted: d.deleted.map((x, idx) => (idx === i ? false : x)),
    }));
  }

  function restoreAll() {
    setDraft(draftFrom(base));
    setError(null);
  }

  function startEdit() {
    setDraft(draftFrom(base));
    setError(null);
    setEditing(true);
  }

  function stopEdit() {
    setDraft(draftFrom(base));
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
    const live = draft.cards.filter((_, i) => !draft.deleted[i]);
    if (live.some((c) => !c.french.trim() || !c.english.trim())) {
      return "Every card needs both a French word and a meaning.";
    }
    for (const deck of decks) {
      const seen = new Set<string>();
      for (let i = 0; i < draft.cards.length; i++) {
        if (draft.deleted[i] || base.origins[i] !== deck.id) continue;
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

  function requestSave() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    if (deletedCount > 0) setConfirmSave(true);
    else saveChanges();
  }

  async function saveChanges() {
    setConfirmSave(false);
    setSaving(true);
    setError(null);
    try {
      const token = await getToken();
      const typedName = draft.deckName.trim();
      const updated = await Promise.all(
        decks.map((deck) => {
          const keep = draft.cards
            .map((_, i) => i)
            .filter((i) => base.origins[i] === deck.id && !draft.deleted[i]);
          const after = keep.map((i) => draft.cards[i]);
          const before = base.cards.filter((_, i) => base.origins[i] === deck.id);
          const name = singleDeck && typedName ? typedName : deck.name;
          const unchanged =
            name === deck.name &&
            after.length === before.length &&
            after.every((c, k) => sameCard(c, before[k]));
          if (unchanged) return Promise.resolve(deck);
          return updateDeck(deck.id, name, after, token);
        })
      );
      const kept = draft.cards.map((_, i) => i).filter((i) => !draft.deleted[i]);
      const next: Base = {
        cards: kept.map((i) => draft.cards[i]),
        origins: kept.map((i) => base.origins[i]),
        deckName: singleDeck && typedName ? typedName : base.deckName,
      };
      setDecks(updated);
      setBase(next);
      setDraft(draftFrom(next));
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const summary = [
    editedCount > 0 && `${editedCount} edited`,
    deletedCount > 0 && `${deletedCount} to delete`,
    nameChanged && "deck renamed",
  ]
    .filter(Boolean)
    .join(", ");

  const toolbarExtra = editing ? (
    <>
      <button className="edit-save" onClick={requestSave} disabled={saving || !dirty}>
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
      ) : base.cards.length === 0 && !editing ? (
        <p className="mode-intro">
          No saved cards yet. Build a deck from your notes or the dictionary, then hit
          <strong> Save</strong> to keep your cards here.
        </p>
      ) : (
        <>
          {editing && (
            <div className="edit-banner">
              <span>
                ✎ Editing
                {dirty ? ` — ${summary}` : ""}. Nothing is saved until you click{" "}
                <strong>Save changes</strong>.
              </span>
              {dirty && (
                <button className="restore-all" onClick={restoreAll} disabled={saving}>
                  ↺ Restore all
                </button>
              )}
            </div>
          )}
          <CardList
            cards={editing ? draft.cards : base.cards}
            onChange={handleChange}
            deckName={editing ? draft.deckName : base.deckName}
            setDeckName={(name) => setDraft((d) => ({ ...d, deckName: name }))}
            deckNameChanged={nameChanged}
            readOnly={!editing}
            hideSave
            toolbarExtra={toolbarExtra}
            originals={editing ? base.cards : undefined}
            deleted={editing ? draft.deleted : undefined}
            onMarkDeleted={markDeleted}
            onRestore={restore}
          />
        </>
      )}
      {confirmSave && (
        <ConfirmDialog
          title="Save and delete?"
          confirmLabel={`Delete ${deletedCount} ${deletedCount === 1 ? "card" : "cards"} and save`}
          onCancel={() => setConfirmSave(false)}
          onConfirm={saveChanges}
        >
          <p>
            {deletedCount === 1 ? "1 card" : `${deletedCount} cards`} will be permanently removed
            from your saved cards. You can't undo this.
          </p>
        </ConfirmDialog>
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
