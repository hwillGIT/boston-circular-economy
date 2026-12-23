/**
 * @fileoverview stageText.ts
 *
 * A repair request moves through stages, a bit like a package on its way to you. This file has
 * the words for each stage.
 *
 * The server decides which stage may follow which. It sends the possible next ones along, so
 * this file never has to know the order.
 */

import type { RepairStage } from '../lib/api';

/** What we say about one stage. */
interface StageText {
  /** What the stage is called. */
  name: string;
  /** What is happening right now, for the visitor who is waiting. */
  now: string;
  /** The words on the button that a clinic volunteer presses to get here. */
  action: string;
}

/**
 * The words for every stage. TypeScript complains here as soon as the server gets a stage we
 * have no words for.
 */
export const STAGE_TEXT: Record<RepairStage, StageText> = {
  submitted: {
    name: 'Sent to the clinic',
    now: 'A volunteer will read your request.',
    action: 'Send',
  },
  triaged: {
    name: 'Accepted by the clinic',
    now: 'The clinic will choose a time for you.',
    action: 'Accept',
  },
  scheduled: {
    name: 'Appointment set',
    now: 'Bring your item to the clinic at this time.',
    action: 'Set appointment',
  },
  in_repair: {
    name: 'Being repaired',
    now: 'A volunteer is working on your item.',
    action: 'Start repair',
  },
  resolved_fixed: { name: 'Fixed', now: 'Your item is ready to use again.', action: 'Mark as fixed' },
  resolved_unfixable: {
    name: 'Could not be fixed',
    now: 'You can look for another way to pass on or recycle your item.',
    action: 'Mark as not fixable',
  },
  abandoned: {
    name: 'Closed',
    now: 'This request will not go further.',
    action: 'Close request',
  },
};

/**
 * Writes a time the way people in Boston say it, such as "Thu, Jan 7, 6:30 PM". A clinic
 * happens in Boston, so its times stay in Boston time wherever the visitor is.
 */
export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

/** Splits a tracking code in two halves. `ABCD-EFGH` is much easier to read over the phone. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
