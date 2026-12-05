export interface Flashcard {
  french: string;
  english: string;
  example_fr?: string | null;
  example_en?: string | null;
  part_of_speech?: string | null;
  gender?: "m" | "f" | "m/f" | null;
  notes?: string | null;
  tags: string[];
}

export interface GenerateResponse {
  source_text: string;
  cards: Flashcard[];
}

export interface AppConfig {
  authEnabled: boolean;
  storageEnabled: boolean;
}

export interface DeckSummary {
  id: string;
  name: string;
  count: number;
  updated_at?: string | null;
}

export interface Deck {
  id: string;
  name: string;
  cards: Flashcard[];
  updated_at?: string | null;
}

export interface AppendResult {
  deck: Deck;
  added: number;
  skipped: number;
  duplicates: { french: string; english: string }[];
  duplicate_indexes: number[];
}

const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

function authHeader(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function generateCards(
  files: File[],
  bulk: boolean,
  token?: string
): Promise<GenerateResponse> {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  form.append("bulk", String(bulk));

  const res = await fetch(`${BASE}/api/generate`, {
    method: "POST",
    headers: authHeader(token),
    body: form,
  });
  if (!res.ok) throw new Error((await res.text()) || "Generation failed");
  return res.json();
}

export async function enrichCards(
  cards: Flashcard[],
  bulk: boolean,
  token?: string
): Promise<Flashcard[]> {
  const res = await fetch(`${BASE}/api/enrich`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ cards, bulk }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Enrich failed");
  return res.json();
}

export interface QuizItem {
  prompt: string;
  answer: string;
  ask_french: boolean;
}

export async function quizChoices(items: QuizItem[], token?: string): Promise<string[][]> {
  const res = await fetch(`${BASE}/api/quiz-choices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Quiz choices failed");
  const data: { distractors: string[] }[] = await res.json();
  return data.map((d) => d.distractors);
}

export async function exportDeck(
  deckName: string,
  cards: Flashcard[],
  token?: string
): Promise<void> {
  const res = await fetch(`${BASE}/api/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ deck_name: deckName, cards }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Export failed");

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${deckName.replace(/\s+/g, "_")}.apkg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function getConfig(): Promise<AppConfig> {
  const res = await fetch(`${BASE}/api/config`);
  if (!res.ok) throw new Error("Config failed");
  const data = await res.json();
  return { authEnabled: !!data.auth_enabled, storageEnabled: !!data.storage_enabled };
}

export async function listDecks(token?: string): Promise<DeckSummary[]> {
  const res = await fetch(`${BASE}/api/decks`, { headers: authHeader(token) });
  if (!res.ok) throw new Error((await res.text()) || "Could not load decks");
  return res.json();
}

export async function getDeck(id: string, token?: string): Promise<Deck> {
  const res = await fetch(`${BASE}/api/decks/${id}`, { headers: authHeader(token) });
  if (!res.ok) throw new Error((await res.text()) || "Could not open deck");
  return res.json();
}

export async function saveDeck(
  name: string,
  cards: Flashcard[],
  token?: string
): Promise<Deck> {
  const res = await fetch(`${BASE}/api/decks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ name, cards }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Save failed");
  return res.json();
}

export async function updateDeck(
  id: string,
  name: string,
  cards: Flashcard[],
  token?: string
): Promise<Deck> {
  const res = await fetch(`${BASE}/api/decks/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ name, cards }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Save failed");
  return res.json();
}

export async function appendToDeck(
  name: string,
  cards: Flashcard[],
  token?: string
): Promise<AppendResult> {
  const res = await fetch(`${BASE}/api/decks/append`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader(token) },
    body: JSON.stringify({ name, cards }),
  });
  if (!res.ok) throw new Error((await res.text()) || "Save failed");
  return res.json();
}

export async function deleteDeck(id: string, token?: string): Promise<void> {
  const res = await fetch(`${BASE}/api/decks/${id}`, {
    method: "DELETE",
    headers: authHeader(token),
  });
  if (!res.ok) throw new Error((await res.text()) || "Delete failed");
}
