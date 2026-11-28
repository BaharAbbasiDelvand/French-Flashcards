import { useState } from "react";
import { CardList } from "./CardList";
import type { Flashcard } from "./api";

const SEPARATORS = ["\t", "=", " — ", " – ", " - ", ":"];

function hasSeparator(segment: string): boolean {
  return SEPARATORS.some((sep) => segment.indexOf(sep) > 0);
}

function splitEntries(text: string): string[] {
  const entries: string[] = [];

  for (const line of text.split("\n")) {
    let current = "";
    for (const segment of line.split(",")) {
      if (current === "") {
        current = segment;
      } else if (hasSeparator(segment)) {
        entries.push(current);
        current = segment;
      } else {
        current += "," + segment;
      }
    }
    if (current.trim()) entries.push(current);
  }

  return entries.map((e) => e.trim()).filter(Boolean);
}

function parseEntries(text: string): Flashcard[] {
  return splitEntries(text).map((entry) => {
    for (const sep of SEPARATORS) {
      const idx = entry.indexOf(sep);
      if (idx > 0) {
        return {
          french: entry.slice(0, idx).trim(),
          english: entry.slice(idx + sep.length).trim(),
          tags: [],
        };
      }
    }
    return { french: entry, english: "", tags: [] };
  });
}

export function VocabMode() {
  const [raw, setRaw] = useState("");
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [deckName, setDeckName] = useState("French Dictionary");

  const entryCount = splitEntries(raw).length;

  return (
    <section>
      <p className="mode-intro">
        One entry per line or separated by commas — French and meaning split by <code>=</code>, a
        tab, or <code> - </code>. Optionally let AI add example sentences and gender.
      </p>

      <textarea
        className="vocab-input"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={"bonjour = hello, bonsoir = good evening\nle chat = the cat\nmanger = to eat"}
      />

      <div className="controls">
        <span className="muted">
          {entryCount} {entryCount === 1 ? "entry" : "entries"}
        </span>
        <button className="generate" onClick={() => setCards(parseEntries(raw))} disabled={!raw.trim()}>
          Build cards
        </button>
      </div>

      {cards.length > 0 && (
        <CardList cards={cards} onChange={setCards} deckName={deckName} setDeckName={setDeckName} />
      )}
    </section>
  );
}
