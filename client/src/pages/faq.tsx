/**
 * Renders the Questions page at `/faq`.
 *
 * The page content is five question and answer pairs, held in the `QUESTIONS` array below. Each
 * pair renders as an accordion row that starts closed.
 */
import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import './Faq.css';

/** Registers the route for `/faq`. Its component is {@link Faq}. */
export const Route = createFileRoute('/faq')({ component: Faq });

/** Holds the page content: question and answer text in display order. */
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

/**
 * Renders the page: a back link to `/`, the heading `Questions`, and the list of rows.
 *
 * @remarks
 * 1. The component reads `QUESTIONS` in array order.
 * 2. Each entry becomes one {@link FaqRow}, keyed by its question text and given its array index.
 *
 * A row is a `button`. The label is plain text inside it, and the page CSS draws the triangle
 * (`faq-page__triangle`).
 */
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

/**
 * Renders one accordion row: the question button and the answer panel that the button opens.
 *
 * @param props.item - The question text for the button and the answer text for the panel.
 * @param props.index - The row position. It builds the panel id `faq-answer-<index>`.
 * @remarks
 * 1. State `open` starts `false`, so the panel renders with the `hidden` attribute.
 * 2. A click on the button flips `open`.
 * 3. The button sets `aria-expanded` to `open` and `aria-controls` to the panel id, so a screen
 *    reader announces the state.
 *
 * Each row holds its own `open` state, so rows open and close independently.
 */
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
