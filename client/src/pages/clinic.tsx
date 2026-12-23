/**
 * @fileoverview clinic.tsx
 *
 * The page where clinic volunteers see the repair requests that came in, and move each one
 * along: accept it, plan a visit, mark it as repaired.
 *
 * A clinic opens the page with a key instead of a name and password. The project does not keep
 * accounts, and a key is enough to know which clinic is asking.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { DecisionEmptyState, DecisionLayout } from '../decision';
import {
  ApiError,
  changeStage,
  getClinicRequests,
  refusalReason,
  type ClinicRepairRequest,
  type RepairStage,
} from '../lib/api';
import { withReference } from '../lib/errors/errorCatalog';
import { formatCode, formatWhen, STAGE_TEXT } from '../repairs/stageText';
import '../repairs/repairs.css';

/** Puts this page at `/clinic`. */
export const Route = createFileRoute('/clinic')({ component: ClinicPage });

/** Where the browser keeps the clinic's key while the tab is open. */
const KEY_ENTRY = 'boston-clinic-key';

/** Finds the key from earlier, so a reload does not ask for it again. */
function storedKey(): string {
  try {
    return window.sessionStorage.getItem(KEY_ENTRY) ?? '';
  } catch {
    return '';
  }
}

/** Keeps the key, or forgets it when it is empty. */
function storeKey(key: string): void {
  try {
    if (key) window.sessionStorage.setItem(KEY_ENTRY, key);
    else window.sessionStorage.removeItem(KEY_ENTRY);
  } catch {
    // The browser refused. The key then lasts until the page reloads.
  }
}

/** Draws the page: first the box for the key, then the requests, with the open ones on top. */
function ClinicPage() {
  const navigate = useNavigate();
  const [key, setKey] = useState(storedKey);
  const [wrongKey, setWrongKey] = useState(false);
  const [requests, setRequests] = useState<ClinicRepairRequest[] | 'loading' | 'failed'>('loading');
  const [reads, setReads] = useState(0);
  // Why the requests did not load. It may carry a reference code.
  const [failure, setFailure] = useState<unknown>();

  /**
   * Forgets the key and goes back to the box. When the server turned the key down, the page
   * says so.
   */
  const signOut = (rejected = false) => {
    storeKey('');
    setKey('');
    setWrongKey(rejected);
    setRequests('loading');
  };

  /**
   * Gets the requests that belong to this key. It does so again after every change, so the page
   * always shows what the server knows.
   */
  useEffect(() => {
    if (!key) return;
    let left = false;
    getClinicRequests(key).then(
      (found) => {
        if (left) return;
        storeKey(key);
        setRequests(found);
      },
      (error: unknown) => {
        if (left) return;
        if (error instanceof ApiError && error.status === 401) signOut(true);
        else {
          setFailure(error);
          setRequests('failed');
        }
      },
    );
    return () => {
      left = true;
    };
  }, [key, reads]);

  /** Asks the server for the requests once more. */
  const readAgain = () => setReads((count) => count + 1);
  /** Goes back to the start page. */
  const goHome = () => void navigate({ to: '/' });

  if (!key) {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start" mainClassName="request-page">
        <h1 className="decision-title">Clinic requests</h1>
        <KeyForm
          wrongKey={wrongKey}
          onKey={(typed) => {
            setWrongKey(false);
            setKey(typed);
          }}
        />
      </DecisionLayout>
    );
  }

  if (requests === 'loading' || requests === 'failed') {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start">
        {requests === 'loading' ? (
          <div className="decision-loading" role="status">
            Loading requests…
          </div>
        ) : (
          <DecisionEmptyState title="The requests did not load" actionLabel="Try again" onAction={readAgain}>
            <p>{withReference('Check your connection.', failure)}</p>
          </DecisionEmptyState>
        )}
      </DecisionLayout>
    );
  }

  const open = requests.filter((request) => request.next_stages.length > 0);
  const finished = requests.filter((request) => request.next_stages.length === 0);
  return (
    <DecisionLayout onBack={goHome} backLabel="Back to start" mainClassName="request-page">
      <h1 className="decision-title">Clinic requests</h1>
      <p role="status">
        {open.length === 1 ? '1 open request' : `${open.length} open requests`}, oldest first.
      </p>
      {open.map((request) => (
        <OpenRequest key={request.tracking_code} request={request} clinicKey={key} onChanged={readAgain} />
      ))}
      {finished.length > 0 && (
        <details>
          <summary>Finished requests ({finished.length})</summary>
          <ul>
            {finished.map((request) => (
              <li key={request.tracking_code}>
                {request.item}, {formatCode(request.tracking_code)}: {STAGE_TEXT[request.stage].name}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="decision-actions">
        <button className="decision-button decision-button--secondary" type="button" onClick={() => signOut()}>
          Sign out
        </button>
      </div>
    </DecisionLayout>
  );
}

/** The box where a volunteer types the clinic's key. */
function KeyForm({ wrongKey, onKey }: { wrongKey: boolean; onKey: (key: string) => void }) {
  const [typed, setTyped] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim()) onKey(typed.trim());
      }}
    >
      <div className="repair-form-fields">
        <label htmlFor="clinic-key">
          Clinic key
          <input
            id="clinic-key"
            type="password"
            autoComplete="current-password"
            required
            aria-describedby="clinic-key-help"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <p id="clinic-key-help" className="decision-field-help">
          The project team gives each clinic its own key.
        </p>
        {wrongKey && (
          <p className="registration-field-error" role="alert">
            This clinic key does not work.
          </p>
        )}
      </div>
      <button className="decision-button" type="submit">
        See requests
      </button>
    </form>
  );
}

/** What one request needs to be shown. */
interface OpenRequestProps {
  /** The request. */
  request: ClinicRepairRequest;
  /** The key, needed for making changes. */
  clinicKey: string;
  /** Runs after a change, so the page can catch up. */
  onChanged: () => void;
}

/**
 * Shows one request, with a button for each stage it may go to next. The server decides which
 * ones those are.
 */
function OpenRequest({ request, clinicKey, onChanged }: OpenRequestProps) {
  const [target, setTarget] = useState<RepairStage | null>(null);
  const id = request.tracking_code;
  const product = [request.brand, request.model, request.year_bought].filter(Boolean).join(', ');
  const contact = [request.email, request.phone].filter(Boolean).join(', ');
  const details: Array<[string, string | null]> = [
    ['Problem', request.problem],
    ['Already tried', request.already_tried],
    ['Product', product],
    ['Visitor', request.name ?? 'Contact details were deleted after 180 days'],
    ['Contact', contact],
    ['Photos', request.photos_allowed ? 'Agrees to be in photos' : 'No photos'],
    ['Appointment', request.appointment_at ? formatWhen(request.appointment_at) : null],
  ];

  return (
    <article className="clinic-request" aria-labelledby={`request-${id}`}>
      <h2 id={`request-${id}`}>{request.item}</h2>
      <p>
        {STAGE_TEXT[request.stage].name} · <span className="tracking-code">{formatCode(id)}</span>
      </p>
      <dl>
        {details.map(
          ([label, value]) =>
            value && (
              <div key={label} style={{ display: 'contents' }}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {target ? (
        <StageForm
          key={target}
          request={request}
          target={target}
          clinicKey={clinicKey}
          onDone={() => {
            setTarget(null);
            onChanged();
          }}
          onCancel={() => setTarget(null)}
        />
      ) : (
        <div className="decision-actions">
          {request.next_stages.map((stage) => (
            <button
              key={stage}
              className={`decision-button${stage === 'abandoned' ? ' decision-button--secondary' : ''}`}
              type="button"
              onClick={() => setTarget(stage)}
            >
              {stage === request.stage ? 'Change appointment' : STAGE_TEXT[stage].action}
              <span className="visually-hidden">: {request.item}</span>
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

/** What the small form for a change needs. */
interface StageFormProps {
  /** The request that is about to change. */
  request: ClinicRepairRequest;
  /** The stage it goes to. */
  target: RepairStage;
  /** The key. */
  clinicKey: string;
  /** Runs when the change is saved. */
  onDone: () => void;
  /** Runs when the volunteer changes their mind. */
  onCancel: () => void;
}

/**
 * Asks what the next stage needs to know, such as a time for a visit or the weight of the item.
 * Then it saves the change.
 */
function StageForm({ request, target, clinicKey, onDone, onCancel }: StageFormProps) {
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const [weight, setWeight] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const id = request.tracking_code;
  const closing = target === 'abandoned';

  /**
   * Sends the change. When someone else got there first, the server says no, and the volunteer
   * reads why.
   */
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProblem('');
    try {
      await changeStage(clinicKey, id, {
        stage: target,
        note: note.trim() || null,
        appointment_at: when ? new Date(when).toISOString() : null,
        weight_lb: weight ? Number(weight) : null,
      });
      onDone();
    } catch (error) {
      setProblem(
        refusalReason(error) ?? withReference('The change was not saved. Try again.', error),
      );
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void save(event)}>
      <div className="repair-form-fields">
        {target === 'scheduled' && (
          <label htmlFor={`when-${id}`}>
            Date and time
            <input
              id={`when-${id}`}
              type="datetime-local"
              required
              value={when}
              onChange={(event) => {
                setWhen(event.target.value);
                setProblem('');
              }}
            />
          </label>
        )}
        {target === 'resolved_fixed' && (
          <label htmlFor={`weight-${id}`}>
            Weight in pounds (optional)
            <input
              id={`weight-${id}`}
              type="number"
              inputMode="decimal"
              min="0.1"
              max="500"
              step="0.1"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
            />
          </label>
        )}
        <label htmlFor={`note-${id}`}>
          {closing ? 'Reason, shown to the visitor' : 'Note to the visitor (optional)'}
          <textarea
            id={`note-${id}`}
            rows={3}
            maxLength={2000}
            required={closing}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {problem && (
          <p className="registration-field-error" role="alert">
            {problem}
          </p>
        )}
      </div>
      <div className="decision-actions">
        <button className="decision-button" type="submit" disabled={saving}>
          {saving ? 'Saving…' : STAGE_TEXT[target].action}
        </button>
        <button className="decision-button decision-button--secondary" type="button" onClick={onCancel}>
          Back
        </button>
      </div>
    </form>
  );
}
