/**
 * Holds the words for each stage of a repair request.
 *
 * The server owns the order of the stages. It sends the next ones a clinic can choose, so nothing
 * here repeats that order.
 */

import type { RepairStage } from '../lib/api';

interface StageText {
  /** Names the stage on the tracking page and the clinic board. */
  name: string;
  /** Tells the visitor what happens now. */
  now: string;
  /** Labels the button that moves a request to this stage. */
  action: string;
}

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

/** Writes a time as people say it in Boston, such as `Thu, Jan 7, 6:30 PM`. */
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

/** Splits an eight-letter tracking code in two, so people can read it aloud. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
