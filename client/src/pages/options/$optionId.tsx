/**
 * Renders the provider detail page at `/options/$optionId`.
 *
 * The route param names one provider as `location-<id>`. A `/search` link adds the four search
 * params. The page loads that provider and shows its cost, distance, timing, source, and contact
 * actions. A sticky bar carries the one primary contact action. A clinic that receives requests here
 * gets a link to the repair form. Any other place gets the question "Did it work out?" after contact.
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

/** Registers the route for `/options/$optionId`. Its component is {@link OptionPage}. */
export const Route = createFileRoute('/options/$optionId')({
  validateSearch: (search) => parseSearchParams(search),
  component: OptionPage,
});

/**
 * Renders the provider detail, or the notice for an invalid link, loading, or a missing option.
 *
 * @remarks
 * 1. The page reads `optionId` from the route params. The pattern `^location-([\w-]+)$` gives the
 *    `locationId`. Any other text gives `null`.
 * 2. `providerContext` picks the context: the search params, the complete journey, or the listing
 *    alone.
 * 3. For an id, an effect calls `getLocation(locationId)` and adapts the row with
 *    `adaptProvider`. A result sets `option`. An empty result sets an error: for a journey, that the
 *    listing no longer matches the selected items, else that it has no matching service.
 * 4. A rejection sets a load-failure error, or the missing-service sentence for a missing route.
 *    The flag `cancelled` drops a result that arrived after the dependencies changed.
 * 5. The render picks one view in this order: invalid id, loading, missing option or error, then
 *    the detail. Each view goes back to the source of the context: `/search` with the same params,
 *    `/results` for a journey, or `/` for a listing alone.
 */
function OptionPage() {
  const { optionId } = Route.useParams();
  const search = Route.useSearch();
  const { zipcode, radius, category, 'service-type': serviceType } = search;
  const navigate = useNavigate();
  const journey = useJourneyState();
  const [option, setOption] = useState<RepairOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [clinic, setClinic] = useState<Clinic>();
  const [askOutcome, setAskOutcome] = useState(false);
  const context = providerContext(search, journey);
  const optionMatch = /^location-([\w-]+)$/.exec(optionId);
  const locationId = optionMatch ? optionMatch[1] : null;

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
          setError('This listing no longer matches the selected items.');
        else setError('This listing has no matching service.');
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            isServiceMissing(err)
              ? 'This server does not give provider details yet.'
              : 'This preview listing could not be loaded.',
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
          title="Option details are unavailable"
          actionLabel={`Return to ${destination}`}
          onAction={goBack}
        >
          <p>This option link is not valid.</p>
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
    return (
      <DecisionLayout onBack={goBack}>
        <DecisionEmptyState
          title="Option details are unavailable"
          actionLabel={`Return to ${destination}`}
          onAction={goBack}
        >
          <p>{error || 'We could not find this option.'}</p>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  // The first contact makes the page ask how the visit went, now and when the visitor comes back.
  const onContact = (kind: 'call' | 'directions' | 'website') => {
    recordEngagement(kind, locationId);
    if (readVisit(locationId) === 'reported') return;
    rememberVisit(locationId, 'contacted');
    setAskOutcome(true);
  };

  // The detail view. The cost label follows the cost group of the option.
  const costLabel =
    option.costGroup === 'free'
      ? 'Listed as free'
      : option.costGroup === 'paid'
        ? 'Paid service; ask for an estimate'
        : 'Cost not provided';

  // The sticky bar holds one outbound action. Order of choice: call the phone number, else open
  // the website, else open the directions link. The content below lists the other actions.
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
          {/* These links offer the website and the directions whenever the bar holds a different
              action. */}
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
      {/* The bar is the last child of the layout, so the Tab order reaches it after the contact
          actions and the registration form. */}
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
