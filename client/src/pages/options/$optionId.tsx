/**
 * @fileoverview $optionId.tsx
 *
 * Everything a visitor needs to know about one place before they go: what it costs, when it is
 * open, what it takes, and how to reach it.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  DecisionEmptyState,
  DecisionLayout,
  goalPresentation,
  OptionDetail,
  parseSearchParams,
  RegistrationForm,
  searchParamsFromJourney,
  serviceTypeLabel,
  StickyActionBar,
  useJourneyState,
  type RepairOption,
} from '../../decision';
import { adaptProvider, providerContext } from '../../decision/providerDetail';
import { findClinic, getLocation, isServiceMissing, type Clinic } from '../../lib/api';
import { recordEngagement } from '../../personas/visit';
import { VisitOutcome } from '../../repairs/VisitOutcome';
import { readVisit, rememberVisit } from '../../repairs/visitMemory';
import { ERROR_CATALOG, type TitledError } from '../../lib/errors/errorCatalog';

/** Puts this page at `/options/…`, with the place's name tag at the end. */
export const Route = createFileRoute('/options/$optionId')({
  validateSearch: (search) => parseSearchParams(search),
  component: OptionPage,
});

/** Draws the page. What it says first depends on how the visitor got here. */
function OptionPage() {
  const { optionId } = Route.useParams();
  const search = Route.useSearch();
  const { zipcode, radius, category, 'service-type': serviceType } = search;
  const navigate = useNavigate();
  const journey = useJourneyState();
  const [option, setOption] = useState<RepairOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TitledError | null>(null);
  const [clinic, setClinic] = useState<Clinic>();
  const [askOutcome, setAskOutcome] = useState(false);
  const context = providerContext(search, journey);
  const optionMatch = /^location-([\w-]+)$/.exec(optionId);
  const locationId = optionMatch ? optionMatch[1] : null;

  /** Gets the place, and asks whether it takes repair requests through this site. */
  useEffect(() => {
    if (locationId === null) return;

    let cancelled = false;
    Promise.all([getLocation(locationId), findClinic(locationId)])
      .then(([location, foundClinic]) => {
        if (cancelled) return;
        recordEngagement('place_opened', locationId);
        setClinic(foundClinic);
        setAskOutcome(readVisit(locationId) === 'contacted');
        const linkSearch = { zipcode, radius, category, 'service-type': serviceType };
        const linkContext = providerContext(linkSearch, journey);
        const adapted = adaptProvider(location, linkContext, journey);
        if (adapted) setOption(adapted);
        else if (linkContext.kind === 'journey')
          setError(ERROR_CATALOG.OPTION_NO_LONGER_MATCHES);
        else setError(ERROR_CATALOG.OPTION_WITHOUT_SERVICE);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            isServiceMissing(err)
              ? ERROR_CATALOG.OPTION_NOT_OFFERED
              : ERROR_CATALOG.OPTION_NOT_LOADED,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [journey, locationId, zipcode, radius, category, serviceType]);

  /** Goes back to the list the visitor came from, or to the start page when there was none. */
  const goBack = () => {
    if (context.kind === 'search') void navigate({ to: '/search', search });
    else if (context.kind === 'journey')
      void navigate({ to: '/results', search: searchParamsFromJourney(journey) });
    else void navigate({ to: '/' });
  };
  const destination = context.kind === 'listing' ? 'start' : 'results';

  if (locationId === null) {
    return (
      <DecisionLayout onBack={goBack}>
        <DecisionEmptyState
          title={ERROR_CATALOG.OPTION_LINK_BROKEN.title}
          actionLabel={`Return to ${destination}`}
          onAction={goBack}
        >
          <p>{ERROR_CATALOG.OPTION_LINK_BROKEN.message}</p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  if (loading) {
    return (
      <DecisionLayout onBack={goBack}>
        <div className="decision-loading" role="status">
          Loading provider details…
        </div>
      </DecisionLayout>
    );
  }

  if (!option || error) {
    const problem = error ?? ERROR_CATALOG.OPTION_NOT_FOUND;
    return (
      <DecisionLayout onBack={goBack}>
        <DecisionEmptyState
          title={problem.title}
          actionLabel={`Return to ${destination}`}
          onAction={goBack}
        >
          <p>{problem.message}</p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  /**
   * Counts that someone called, asked for directions, or opened the website. From then on the
   * page asks how the visit went, until it gets an answer.
   */
  const onContact = (kind: 'call' | 'directions' | 'website') => {
    recordEngagement(kind, locationId);
    if (readVisit(locationId) === 'reported') return;
    rememberVisit(locationId, 'contacted');
    setAskOutcome(true);
  };

  // The words for the cost.
  const costLabel =
    option.costGroup === 'free'
      ? 'Listed as free'
      : option.costGroup === 'paid'
        ? 'Paid service; ask for an estimate'
        : 'Cost not provided';

  // The bar has room for one action. A phone call is best, because it answers "will you take my
  // item?" right away. Then the website, then the directions.
  const directionsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(option.address)}`;
  const barAction = option.phone
    ? { href: `tel:${option.phone}`, label: 'Call provider', kind: 'call' as const, external: false }
    : option.website
      ? { href: option.website, label: 'Visit website', kind: 'website' as const, external: true }
      : { href: directionsHref, label: 'Get directions', kind: 'directions' as const, external: true };

  const optionNoun =
    context.kind === 'search'
      ? serviceTypeLabel(context.params.serviceType)
      : goalPresentation(journey.goal).optionNoun;

  return (
    <DecisionLayout
      mainClassName="decision-main--wide decision-main--has-bar"
      onBack={goBack}
      backLabel={`Back to ${destination}`}
    >
      <div className="preview-notice" role="note">
        <strong>Preview listing:</strong> Contact the provider to verify every detail before making
        a trip.
      </div>
      <OptionDetail
        name={option.name}
        type={`${option.optionType} · ${costLabel}`}
        address={option.address}
        summary={option.acceptedItems}
        facts={[
          { label: 'Cost', value: costLabel },
          { label: 'Distance', value: option.distance },
          { label: 'Hours or timing', value: option.timing },
          { label: 'Source', value: option.source },
          { label: 'Last verified', value: option.lastVerified },
        ]}
      >
        <section className="option-actions" aria-labelledby="contact-heading">
          <h2 id="contact-heading">Contact and directions</h2>
          <p>
            Confirm that this provider can help with your exact item, then ask about cost, timing,
            item condition requirements, and any appointment or registration requirement.
          </p>
          {/* The other ways to reach the place, as far as the bar does not show them
              already. */}
          <div className="decision-actions">
            {option.website && barAction.label !== 'Visit website' && (
              <a
                className="decision-button decision-button--secondary"
                href={option.website}
                onClick={() => onContact('website')}
                target="_blank"
                rel="noreferrer"
              >
                Visit website
              </a>
            )}
            {barAction.label !== 'Get directions' && (
              <a
                className="decision-button decision-button--secondary"
                href={directionsHref}
                onClick={() => onContact('directions')}
                target="_blank"
                rel="noreferrer"
              >
                Get directions
              </a>
            )}
          </div>
          {!option.phone && !option.website && (
            <p className="detail-unknown">
              Phone and website are not included in this preview listing. Use directions to identify
              the location.
            </p>
          )}
        </section>
        {clinic ? (
          <section aria-labelledby="request-heading">
            <h2 id="request-heading">Ask this clinic for a repair</h2>
            <p>Tell {clinic.name} about your item. You get a code to follow your request.</p>
            <button
              className="decision-button"
              type="button"
              onClick={() =>
                void navigate({ to: '/repair-form', search: { location: locationId, ...search } })
              }
            >
              Start a repair request
            </button>
          </section>
        ) : (
          <>
            <RegistrationForm locationId={locationId} providerName={option.name} />
            {askOutcome && (
              <VisitOutcome
                placeId={locationId}
                zipcode={String(zipcode ?? journey.locationInput).trim()}
                onAnswered={() => rememberVisit(locationId, 'reported')}
              />
            )}
          </>
        )}
        <section aria-labelledby="services-heading">
          <h2 id="services-heading">Services and accepted items</h2>
          <p>{option.acceptedItems}</p>
          <p className="detail-unknown">
            The data does not confirm brand, model, condition, parts, or appointment availability.
          </p>
        </section>
        <section aria-labelledby="alternatives-detail-heading">
          <h2 id="alternatives-detail-heading">If this option cannot help</h2>
          <p>
            {context.kind === 'listing'
              ? 'Choose a goal to compare providers. '
              : `Return to the results for another ${optionNoun} provider or choose a different goal. `}
            Repair, reuse, other circular choices, and responsible recycling remain available.
          </p>
          <button
            className="decision-text-button"
            type="button"
            onClick={() => void navigate({ to: '/decision/goal' })}
          >
            {context.kind === 'listing' ? 'Choose a goal' : 'Choose a different goal'}
          </button>
        </section>
      </OptionDetail>
      {/* The bar comes last, so the Tab key reaches it after everything on the page. */}
      <StickyActionBar ariaLabel={barAction.label}>
        <a
          className="decision-button"
          href={barAction.href}
          onClick={() => onContact(barAction.kind)}
          {...(barAction.external ? { target: '_blank', rel: 'noreferrer' } : {})}
        >
          {barAction.label}
        </a>
      </StickyActionBar>
    </DecisionLayout>
  );
}
