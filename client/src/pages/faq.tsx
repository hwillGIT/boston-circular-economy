/**
 * @fileoverview faq.tsx
 *
 * Questions people often ask, with short answers.
 */

import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import './Faq.css';

/** Puts this page at `/faq`. */
export const Route = createFileRoute('/faq')({ component: Faq });

/**
 * The questions and answers, in the order they appear. Add one here and it shows up on the
 * page.
 */
const QUESTIONS: Array<{ question: string; answer: string }> = [
  {
    question: 'Is it free?',
    answer:
      'Some places are free. Others charge. Every place says what it costs before you go — the list shows FREE, a price, or COST UNKNOWN.',
  },
  {
    question: 'Do I need an account?',
    answer: 'No. This repair journey does not ask you to register or sign in.',
  },
  {
    question: 'What if my item cannot be fixed?',
    answer:
      'Your recommendation includes reuse, other circular choices, and recycling as alternatives.',
  },
  {
    question: 'Why do you ask for my ZIP code or city?',
    answer:
      'So we can show places near you, and how far each one is. We never ask for your exact location.',
  },
  {
    question: 'What do you save about my visit?',
    answer:
      'Your answers and any changes to them, your ZIP code, the date, and which places you opened or contacted. We save no name and no account, and we cannot tell that two visits came from the same person. If you send a repair request, your contact details are kept apart from your visit.',
  },
];

/** Draws the page. */
function Faq() {
  return (
    <div className="faq-page">
      <Link to="/" className="faq-page__back">
        ← Back
      </Link>
      <h1>Questions</h1>
      <div className="faq-page__list">
        {QUESTIONS.map((item, i) => (
          <FaqRow key={item.question} item={item} index={i} />
        ))}
      </div>
    </div>
  );
}

/** One question. The answer unfolds when it is pressed. */
function FaqRow({
  item,
  index,
}: {
  item: { question: string; answer: string };
  index: number;
}) {
  const [open, setOpen] = useState(false);
  const panelId = `faq-answer-${index}`;
  return (
    <div className="faq-page__item">
      <button
        type="button"
        className="faq-page__question"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        <span className="faq-page__triangle" aria-hidden="true" />
        <span className="faq-page__question-text">{item.question}</span>
      </button>
      <div id={panelId} className="faq-page__answer" hidden={!open}>
        <p>{item.answer}</p>
      </div>
    </div>
  );
}
