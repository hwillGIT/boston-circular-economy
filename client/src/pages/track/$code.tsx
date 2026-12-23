/**
 * @fileoverview $code.tsx
 *
 * The page where a visitor follows a repair request. The tracking code in the address is all
 * they need, so there is no account to make.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DecisionEmptyState, DecisionLayout } from '../../decision';
import {
  ApiError,
  cancelRepairRequest,
  getRepairRequest,
  type RepairRequestStatus,
} from '../../lib/api';
import { formatCode, formatWhen, STAGE_TEXT } from '../../repairs/stageText';
import { ERROR_CATALOG, type ErrorDefinition } from '../../lib/errors/errorCatalog';
import { explainRefusal } from '../../lib/errors/explainError';
import '../../repairs/repairs.css';

/** Puts this page at `/track/…`, with the tracking code at the end. */
export const Route = createFileRoute('/track/$code')({ component: TrackPage });

/** What the page is showing: the request, one moment, a code we do not know, or a problem. */
type Loaded = RepairRequestStatus | 'loading' | 'unknown' | 'failed';

/** Draws the request: its stage, what happens next, and everything that happened before. */
function TrackPage() {
  const { code } = Route.useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState<Loaded>('loading');
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<ErrorDefinition | null>(null);

  /** Gets the request from the server. */
  useEffect(() => {
    let left = false;
    getRepairRequest(code).then(
      (found) => {
        if (!left) setRequest(found);
      },
      (error: unknown) => {
        if (!left) setRequest(error instanceof ApiError && error.status === 404 ? 'unknown' : 'failed');
      },
    );
    return () => {
      left = true;
    };
  }, [code, attempt]);

  /**
   * Cancels the request, after the visitor has said they are sure. If the clinic already
   * started, the server says no and the page explains why.
   */
  const cancel = async () => {
    setProblem(null);
    try {
      setRequest(await cancelRepairRequest(code));
    } catch (error) {
      setProblem(explainRefusal(error) ?? ERROR_CATALOG.CANCEL_NOT_SAVED);
    }
    setConfirming(false);
  };

  /** Goes back to the start page. */
  const goHome = () => void navigate({ to: '/' });

  if (request === 'loading') {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start">
        <div className="decision-loading" role="status">
          Loading your request…
        </div>
      </DecisionLayout>
    );
  }

  if (request === 'unknown') {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start">
        <DecisionEmptyState
          title={ERROR_CATALOG.TRACKING_CODE_UNKNOWN.title}
          actionLabel="Enter the code again"
          onAction={() => void navigate({ to: '/track' })}
        >
          <p>{ERROR_CATALOG.TRACKING_CODE_UNKNOWN.message}</p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  if (request === 'failed') {
    return (
      <DecisionLayout onBack={goHome} backLabel="Back to start">
        <DecisionEmptyState
          title={ERROR_CATALOG.TRACKING_NOT_LOADED.title}
          actionLabel="Try again"
          onAction={() => {
            setRequest('loading');
            setAttempt((count) => count + 1);
          }}
        >
          <p>{ERROR_CATALOG.TRACKING_NOT_LOADED.message}</p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  const stage = STAGE_TEXT[request.stage];
  return (
    <DecisionLayout onBack={goHome} backLabel="Back to start" mainClassName="request-page">
      <p className="decision-kicker">{request.clinic_name}</p>
      <h1 className="decision-title">{request.item}</h1>

      <section className="request-now" aria-live="polite">
        <h2>{stage.name}</h2>
        {request.stage === 'scheduled' && request.appointment_at && (
          <p className="request-now__when">{formatWhen(request.appointment_at)}</p>
        )}
        <p>{stage.now}</p>
      </section>

      <p>
        Your tracking code is <strong className="tracking-code">{formatCode(request.tracking_code)}</strong>.
        Save it or bookmark this page, and come back to see changes. We do not send messages.
      </p>

      <h2>What has happened</h2>
      <ol className="request-history">
        {request.history.map((change) => (
          <li key={change.changed_at}>
            <strong>{STAGE_TEXT[change.stage].name}</strong>
            <time dateTime={change.changed_at}>{formatWhen(change.changed_at)}</time>
            {change.note && <p>{change.note}</p>}
          </li>
        ))}
      </ol>

      {problem && (
        <p className="registration-field-error" role="alert">
          {problem.message}
        </p>
      )}
      {request.can_cancel && (
        <div className="decision-actions">
          {confirming ? (
            <>
              <button className="decision-button" type="button" onClick={() => void cancel()}>
                Yes, cancel request
              </button>
              <button
                className="decision-button decision-button--secondary"
                type="button"
                onClick={() => setConfirming(false)}
              >
                Keep request
              </button>
            </>
          ) : (
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => setConfirming(true)}
            >
              Cancel this request
            </button>
          )}
        </div>
      )}
    </DecisionLayout>
  );
}
