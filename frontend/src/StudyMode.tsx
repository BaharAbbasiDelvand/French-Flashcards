import { useEffect, useRef, useState } from "react";
import type { Flashcard } from "./api";

export function StudyMode({ cards, onClose }: { cards: Flashcard[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const touchStartY = useRef<number | null>(null);

  function move(delta: number) {
    setIndex((i) => Math.max(0, Math.min(cards.length - 1, i + delta)));
    setFlipped(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowUp" || e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") move(-1);
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cards.length, onClose]);

  function onTouchStart(e: React.TouchEvent) {
    touchStartY.current = e.touches[0].clientY;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartY.current === null) return;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartY.current = null;
    if (Math.abs(dy) > 50) move(dy < 0 ? 1 : -1);
  }

  const card = cards[index];
  const meta = [card.gender, card.part_of_speech].filter(Boolean).join(" · ");

  return (
    <div className="study">
      <div className="study-bar">
        <span className="study-count">
          {index + 1} / {cards.length}
        </span>
        <button className="study-close" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div
        className="study-card"
        onClick={() => setFlipped((f) => !f)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {!flipped ? (
          <div className="study-face" key={`${index}-front`}>
            <div className="study-fr">{card.french}</div>
            <div className="study-hint">tap to reveal</div>
          </div>
        ) : (
          <div className="study-face" key={`${index}-back`}>
            <div className="study-fr small">{card.french}</div>
            <div className="study-en">{card.english || "—"}</div>
            {card.example_fr && <div className="study-ex">{card.example_fr}</div>}
            {card.example_en && <div className="study-ex faint">{card.example_en}</div>}
            {meta && <div className="study-meta">{meta}</div>}
          </div>
        )}
      </div>

      <div className="study-nav">
        <button onClick={() => move(-1)} disabled={index === 0}>
          ‹ Prev
        </button>
        <span className="study-tip">Tap to flip · swipe up/down or ↑ ↓ keys</span>
        <button onClick={() => move(1)} disabled={index === cards.length - 1}>
          Next ›
        </button>
      </div>
    </div>
  );
}
