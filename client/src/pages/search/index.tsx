/**
 * Renders the provider search page that registers the route id `/search/`.
 *
 * The URL carries four params: ZIP code, radius, item category, and service type. The page lists
 * the matching providers, grouped by cost, ten at a time.
 */
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  adaptSearchOptions,
  checkSearchParams,
  DecisionEmptyState,
  DecisionLayout,
  optionFacts,
  parseSearchParams,
  ResultCards,
  ReuseCoverage,
  reuseActivitySentence,
  serviceTypeTitle,
  type RepairOption,
  type ValidSearchParams,
} from '../../decision';
import { getLocations } from '../../lib/api';

/**
 * Registers the route for `/search/`.
 *
 * `validateSearch` runs {@link parseSearchParams}, which keeps raw values so that the page can
 * name each bad param. The page component is {@link SearchPage}.
 */
export const Route = createFileRoute('/search/')({
  validateSearch: (search) => parseSearchParams(search),
  component: SearchPage,
});

/** Counts the providers shown on first paint, and the providers that each `Show more` adds. */
const FIRST_PAGE_SIZE = 10;

/**
 * Renders the search results, or the notice for invalid params, loading, an error, or no match.
 *
 * @remarks
 * 1. {@link checkSearchParams} validates the search params on read, and again whenever their
 *    serialized form changes.
 * 2. For valid params, an effect resets the page to 10 shown providers. It then calls
 *    `getLocations` with `service-type`, `category`, `zipcode`, `radius`, and `limit: 100`. The
 *    response rows are the set that the page lists.
 * 3. A response sets `total` from `meta.total` and `options` from {@link adaptSearchOptions}.
 * 4. A rejection sets `error`. A message that matches `not covered by the listings` gets a
 *    ZIP-specific sentence. Any other rejection gets the generic load sentence.
 * 5. The render slices `options` to `shownCount` and groups the slice by `costGroup`. It builds the
 *    context sentence from ZIP, radius, and category.
 * 6. `Show more` adds 10 to `shownCount`, up to `options.length`.
 *
 * The cleanup flag `cancelled` drops the result of a request that finished after the params
 * changed.
 */
function SearchPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const searchKey = JSON.stringify(search);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const check = useMemo(() => checkSearchParams(search), [searchKey]);
  const [options, setOptions] = useState<RepairOption[]>([]);
  const [total, setTotal] = useState(0);
  const [shownCount, setShownCount] = useState(FIRST_PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!check.valid) {
      setLoading(false);
      return;
    }
    const params: ValidSearchParams = check.params;
    // One request carries all four params and the row limit.
    let cancelled = false;
    setLoading(true);
    setError('');
    // A new search starts at the first page.
    setShownCount(FIRST_PAGE_SIZE);
    getLocations({
      'service-type': params.serviceType,
      category: params.category,
      zipcode: params.zipcode,
      radius: params.radius,
      limit: 100,
    })
      .then((response) => {
        if (cancelled) return;
        setTotal(response.meta.total);
        setOptions(adaptSearchOptions(response.data, params.serviceType, params.category));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // The coverage message gets its own sentence.
        const message = err instanceof Error ? err.message : '';
        if (/not covered by the listings/.test(message)) {
          setError(
            `We do not have listings under ZIP ${params.zipcode} yet, so we cannot work out distances from it. Try a Boston-area ZIP, or go back and choose another search.`,
          );
        } else {
          setError('We could not load listings right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [check]);

  // A card selection opens the provider page `/options/<option id>`.
  const viewOption = (option: RepairOption) => {
    void navigate({ to: '/options/$optionId', params: { optionId: option.id } });
  };

  // Maps one cost group to the card list. A `reuse` search appends one sentence about what the
  // place does, after the accepted-items facts.
  const cardResults = (group: RepairOption[]) =>
    group.map((option) => {
      const activitySentence =
        params.serviceType === 'reuse' ? reuseActivitySentence(option.activities) : undefined;
      const facts = optionFacts(option).map((label) => ({ label }));
      if (activitySentence) facts.push({ label: activitySentence });
      return {
        id: option.id,
        name: option.name,
        type: option.optionType,
        summary: option.address,
        facts,
      };
    });

  // View 1: invalid params list each problem and offer links out of the page.
  if (!check.valid) {
    return (
      <DecisionLayout
        mainClassName="decision-main--wide"
        onBack={() => void navigate({ to: '/decision/goal' })}
        backLabel="Back to decide"
      >
        <p className="decision-kicker">Search</p>
        <h1 className="decision-title">This search link needs a fix</h1>
        <DecisionEmptyState title="We could not run this search">
          <p>Something is missing or wrong in the link:</p>
          <ul>
            {check.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          <p>
            A working search link looks like this: a five-digit ZIP code, a distance in miles, an
            item category, and a service type of repair, reuse, or donate.
          </p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/' })}
            >
              Start over
            </button>
          </div>
        </DecisionEmptyState>
      </DecisionLayout>
    );
  }

  const params = check.params;
  // The list is a slice of `options`. Each `Show more` tap adds 10 rows below the rows already
  // shown, up to the 100 rows that the request returns at most.
  const shown = options.slice(0, shownCount);
  const allShown = shown.length >= options.length;
  const grouped = {
    free: shown.filter((option) => option.costGroup === 'free'),
    paid: shown.filter((option) => option.costGroup === 'paid'),
    unknown: shown.filter((option) => option.costGroup === 'unknown'),
  };
  // The intro sentence: ZIP, radius with its unit, and the category or `all item types`.
  const searchContext = `Near ZIP ${params.zipcode}, within ${params.radius} ${
    params.radius === 1 ? 'mile' : 'miles'
  }${params.category ? `, for ${params.category}` : ', for all item types'}.`;

  return (
    <DecisionLayout
      mainClassName="decision-main--wide"
      onBack={() => void navigate({ to: '/decision/goal' })}
      backLabel="Back to decide"
    >
      <p className="decision-kicker">{serviceTypeTitle(params.serviceType)}</p>
      <h1 className="decision-title">{serviceTypeTitle(params.serviceType)}</h1>
      <p className="decision-intro">
        {searchContext} Contact each provider to confirm your exact item, price, timing,
        registration needs, and availability before making a trip.
      </p>
      <div className="preview-notice" role="note">
        <strong>Preview data:</strong> Listings are not endorsements. Distances are straight-line
        distances from the centre of your ZIP.
        {total > FIRST_PAGE_SIZE && !allShown
          ? ` Showing the first ${shown.length} of ${total} matching providers.`
          : ''}
        {total > FIRST_PAGE_SIZE && allShown ? ` Showing all ${total} matching providers.` : ''}
        {` Unknown details stay clearly marked.`}
      </div>

      {/* A search with no `category` param lists every provider that matches the other params.
        The note asks the visitor to call each place to confirm it takes the item. */}
      {!loading && !error && params.category === undefined && (
        <p className="acceptance-warning" role="note">
          <strong>No item category was given:</strong> these results are not filtered by what
          each place takes, so a place listed here may not take your item — not confirmed, call
          first before you go.
        </p>
      )}

      {/* A `reuse` search starts with the coverage list of reuse ways and the provider count for
        each way. */}
      {!loading && !error && params.serviceType === 'reuse' && <ReuseCoverage options={options} />}

      {loading && (
        <div className="decision-loading" role="status">
          Loading {params.serviceType} options…
        </div>
      )}
      {error && (
        <DecisionEmptyState
          title="The listings did not load"
          actionLabel="Try again"
          onAction={() => window.location.reload()}
        >
          <p>{error}</p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
          </div>
        </DecisionEmptyState>
      )}
      {!loading && !error && options.length === 0 && (
        <DecisionEmptyState title="No match is available in the preview data">
          <p>
            No {params.serviceType} provider is listed
            {params.category ? ` for ${params.category}` : ''} near ZIP {params.zipcode} in the
            preview data. Try another service type or item category.
          </p>
          <div className="decision-actions decision-actions--centered">
            <button
              className="decision-button"
              type="button"
              onClick={() => void navigate({ to: '/decision/goal' })}
            >
              Back to decide
            </button>
            <button
              className="decision-button decision-button--secondary"
              type="button"
              onClick={() => void navigate({ to: '/' })}
            >
              Start over
            </button>
          </div>
        </DecisionEmptyState>
      )}

      {!loading && !error && shown.length > 0 && (
        <>
          {grouped.free.length === 0 && params.serviceType === 'repair' && (
            <section className="result-group-empty" aria-labelledby="free-heading">
              <h2 id="free-heading">Free options</h2>
              <p>
                No free repair option is confirmed in the current preview data. We will not label an
                unknown price as free.
              </p>
            </section>
          )}
          {grouped.free.length > 0 && (
            <ResultCards
              heading="Free options"
              headingId="free-options-heading"
              results={cardResults(grouped.free)}
              onSelect={(result) =>
                viewOption(grouped.free.find((option) => option.id === result.id)!)
              }
            />
          )}
          {grouped.paid.length > 0 && (
            <ResultCards
              heading="Paid options"
              headingId="paid-options-heading"
              results={cardResults(grouped.paid)}
              onSelect={(result) =>
                viewOption(grouped.paid.find((option) => option.id === result.id)!)
              }
            />
          )}
          {grouped.unknown.length > 0 && (
            <ResultCards
              heading="Cost to confirm"
              headingId="unknown-cost-options-heading"
              results={cardResults(grouped.unknown)}
              onSelect={(result) =>
                viewOption(grouped.unknown.find((option) => option.id === result.id)!)
              }
            />
          )}
          {!allShown && (
            <button
              className="decision-button decision-button--secondary decision-show-more"
              type="button"
              onClick={() =>
                setShownCount((count) => Math.min(count + FIRST_PAGE_SIZE, options.length))
              }
            >
              Show more
            </button>
          )}
        </>
      )}
    </DecisionLayout>
  );
}
