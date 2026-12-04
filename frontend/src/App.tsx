import { useState } from "react";
import { useAuth } from "./auth-context";
import { useConfig } from "./config-context";
import { Hub, type HubItem } from "./Hub";
import { VocabMode } from "./VocabMode";
import { NotesMode } from "./NotesMode";
import { DecksMode } from "./DecksMode";
import { SignIn, Loading } from "./Auth";
import "./App.css";

type View = "home" | "create" | "notes" | "dictionary" | "decks";

const PARENT: Record<View, View | null> = {
  home: null,
  create: "home",
  notes: "create",
  dictionary: "create",
  decks: "home",
};

const SUBTITLES: Record<View, string> = {
  home: "Your French study workshop — pick what you want to do.",
  create: "Choose how to build your flashcards.",
  notes: "Drop your notes, let AI build French flashcards, export to Anki.",
  dictionary: "Type words and their meanings, build a deck, export to Anki.",
  decks: "Your saved decks, ready to study, edit, or export.",
};

const CREATE_ITEMS: HubItem[] = [
  {
    id: "notes",
    title: "Depuis mes notes",
    subtitle: "Upload notes, PDFs, or photos of handwriting",
    icon: "↑",
  },
  {
    id: "dictionary",
    title: "Dictionnaire",
    subtitle: "Type words and their meanings, one per line",
    icon: "≡",
  },
  { id: "soon", title: "Plus à venir", subtitle: "More methods coming soon", icon: "+" },
];

export default function App() {
  const { enabled, isLoading, isAuthenticated, user, login, logout } = useAuth();
  const { storageEnabled, authEnabled } = useConfig();
  const [view, setView] = useState<View>("home");
  const parent = PARENT[view];

  if (enabled && isLoading) return <Loading />;
  if (enabled && !isAuthenticated) return <SignIn onLogin={login} />;

  const homeItems: HubItem[] = [
    {
      id: "create",
      title: "Create flashcards",
      subtitle: "Build decks from notes, word lists, and more",
      icon: "✎",
    },
    ...(storageEnabled && authEnabled && isAuthenticated
      ? [
          {
            id: "decks",
            title: "Mes paquets",
            subtitle: "Open, study, or edit your saved decks",
            icon: "❏",
          } as HubItem,
        ]
      : []),
    { id: "soon", title: "Plus à venir", subtitle: "More tools coming soon", icon: "+" },
  ];

  return (
    <div className="page">
      {enabled && (
        <div className="authbar">
          {user?.picture && <img className="avatar" src={user.picture} alt="" />}
          <span className="who">{user?.name ?? user?.email}</span>
          <button className="signout" onClick={logout}>
            Sign out
          </button>
        </div>
      )}

      <header>
        <div className="flag" aria-hidden />
        <h1 className="brand" onClick={() => setView("home")}>
          Cartes françaises
        </h1>
        <p>{SUBTITLES[view]}</p>
      </header>

      {parent && view !== "decks" && (
        <button className="back" onClick={() => setView(parent)}>
          ← Back
        </button>
      )}

      {view === "home" && <Hub items={homeItems} onSelect={(id) => setView(id as View)} />}
      {view === "create" && <Hub items={CREATE_ITEMS} onSelect={(id) => setView(id as View)} />}
      {view === "notes" && <NotesMode />}
      {view === "dictionary" && <VocabMode />}
      {view === "decks" && <DecksMode onExit={() => setView("home")} />}
    </div>
  );
}
