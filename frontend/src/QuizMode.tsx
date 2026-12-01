import { useEffect, useState } from "react";
import type { Flashcard } from "./api";

interface Question {
  prompt: string;
  answer: string;
  options: string[];
  askFrench: boolean;
}

const MAX_QUESTIONS = 20;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildQuiz(cards: Flashcard[]): Question[] {
  const usable = cards.filter((c) => c.french.trim() && c.english.trim());
  const picked = shuffle(usable).slice(0, MAX_QUESTIONS);

  return picked.map((card) => {
    const askFrench = Math.random() < 0.5;
    const prompt = askFrench ? card.french : card.english;
    const answer = askFrench ? card.english : card.french;
    const pool = usable
      .map((c) => (askFrench ? c.english : c.french))
      .filter((v) => v.trim() && v !== answer);
    const distractors = shuffle([...new Set(pool)]).slice(0, 3);
    return { prompt, answer, options: shuffle([answer, ...distractors]), askFrench };
  });
}

export function QuizMode({ cards, onClose }: { cards: Flashcard[]; onClose: () => void }) {
  const [questions, setQuestions] = useState<Question[]>(() => buildQuiz(cards));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  function choose(option: string) {
    if (selected !== null || finished) return;
    setSelected(option);
    if (option === questions[index].answer) setScore((s) => s + 1);
  }

  function next() {
    if (index + 1 >= questions.length) {
      setFinished(true);
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
  }

  function restart() {
    setQuestions(buildQuiz(cards));
    setIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (finished) return;
      const q = questions[index];
      if (!q) return;
      if (selected === null && /^[1-4]$/.test(e.key)) {
        const option = q.options[Number(e.key) - 1];
        if (option !== undefined) choose(option);
      } else if (selected !== null && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (questions.length === 0) {
    return (
      <div className="quiz">
        <div className="quiz-bar">
          <span className="quiz-count">Quiz</span>
          <button className="study-close" onClick={onClose} title="Close">
            ×
          </button>
        </div>
        <div className="quiz-empty">
          Add at least a couple of cards with both the French and the meaning filled in, then try the
          quiz.
        </div>
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="quiz">
        <div className="quiz-bar">
          <span className="quiz-count">Résultats</span>
          <button className="study-close" onClick={onClose} title="Close">
            ×
          </button>
        </div>
        <div className="quiz-result">
          <div className="quiz-score">
            {score} / {questions.length}
          </div>
          <div className="quiz-pct">{pct}%</div>
          <div className="quiz-actions">
            <button className="quiz-restart" onClick={restart}>
              ↻ New quiz
            </button>
            <button className="quiz-done" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  const q = questions[index];
  const direction = q.askFrench ? "French → English" : "English → French";

  return (
    <div className="quiz">
      <div className="quiz-bar">
        <span className="quiz-count">
          Question {index + 1} / {questions.length}
        </span>
        <span className="quiz-tally">Score {score}</span>
        <button className="study-close" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="quiz-body">
        <div className="quiz-dir">{direction}</div>
        <div className="quiz-prompt">{q.prompt}</div>

        <div className="quiz-options">
          {q.options.map((option, i) => {
            const isAnswer = option === q.answer;
            const isChosen = option === selected;
            let state = "";
            if (selected !== null) {
              if (isAnswer) state = "correct";
              else if (isChosen) state = "wrong";
            }
            return (
              <button
                key={i}
                className={`quiz-option ${state}`}
                onClick={() => choose(option)}
                disabled={selected !== null}
              >
                <span className="quiz-key">{i + 1}</span>
                {option}
              </button>
            );
          })}
        </div>
      </div>

      <div className="quiz-nav">
        <span className="study-tip">Pick an answer · 1–4 keys · Enter for next</span>
        <button className="quiz-next" onClick={next} disabled={selected === null}>
          {index + 1 >= questions.length ? "See results" : "Next ›"}
        </button>
      </div>
    </div>
  );
}
