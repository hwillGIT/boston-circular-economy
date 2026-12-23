/**
 * Serves `/clinic`, where volunteers read the requests sent to their clinic and move each one on.
 *
 * The clinic key stays in this tab. Closing the tab signs the volunteer out.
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
import { formatCode, formatWhen, STAGE_TEXT } from '../repairs/stageText';
import '../repairs/repairs.css';

export const Route = createFileRoute('/clinic')({ component: ClinicPage });

const KEY_ENTRY = 'boston-clinic-key';

function storedKey(): string {
  try {
    return window.sessionStorage.getItem(KEY_ENTRY) ?? '';
  } catch {
    return '';
  }
}

function storeKey(key: string): void {
  try {
    if (key) window.sessionStorage.setItem(KEY_ENTRY, key);
    else window.sessionStorage.removeItem(KEY_ENTRY);
  } catch {
    // Storage is blocked. The key then lasts until the page reloads.
  }
}

function ClinicPage() {
  const navigate = useNavigate();
  const [key, setKey] = useState(storedKey);
  const [wrongKey, setWrongKey] = useState(false);
  const [requests, setRequests] = useState<ClinicRepairRequest[] | 'loading' | 'failed'>('loading');
  const [reads, setReads] = useState(0);

  const signOut = (rejected = false) => {
    storeKey('');
    setKey('');
    setWrongKey(rejected);
    setRequests('loading');
  };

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
        else setRequests('failed');
      },
    );
    return () => {
      left = true;
    };
  }, [key, reads]);

  const readAgain = () => setReads((count) => count + 1);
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
            <p>Check your connection.</p>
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

interface OpenRequestProps {
  request: ClinicRepairRequest;
  clinicKey: string;
  onChanged: () => void;
}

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

interface StageFormProps {
  request: ClinicRepairRequest;
  target: RepairStage;
  clinicKey: string;
  onDone: () => void;
  onCancel: () => void;
}

/** Asks for what one change needs, then saves it. */
function StageForm({ request, target, clinicKey, onDone, onCancel }: StageFormProps) {
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const [weight, setWeight] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const id = request.tracking_code;
  const closing = target === 'abandoned';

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
      setProblem(refusalReason(error) ?? 'The change was not saved. Try again.');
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
