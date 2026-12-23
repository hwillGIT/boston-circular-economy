/**
 * @fileoverview FrontendErrorBoundary.tsx
 *
 * Think of this file as a circuit breaker. When one part of the site fails while it is being
 * drawn, React would normally take everything off the screen. This catches the failure and shows
 * a notice instead.
 *
 * The router already does this for each page, with the same notice. This one stands around the
 * router, for the rare case that the shell itself fails.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { mapBrowserErrorToCatalog, type MappedFrontendError } from '../lib/errors/errorCatalog';
import { reportToConsole, type FrontendErrorReporter } from '../lib/errors/GlobalErrorInterceptor';
import ErrorNotice from './ErrorNotice';

/** What the circuit breaker needs. */
interface FrontendErrorBoundaryProps {
  /** Everything it protects. */
  children: ReactNode;
  /** Who writes the error down. */
  onError?: FrontendErrorReporter;
}

/** What it remembers: the error, or nothing while all is well. */
interface FrontendErrorBoundaryState {
  mappedError: MappedFrontendError | null;
}

/** Shows its children, or a notice when they fail. React only offers this to a class. */
export default class FrontendErrorBoundary extends Component<
  FrontendErrorBoundaryProps,
  FrontendErrorBoundaryState
> {
  /** All is well until something fails. */
  state: FrontendErrorBoundaryState = { mappedError: null };

  /** React calls this first when a child fails. It puts the notice on the screen. */
  static getDerivedStateFromError(error: unknown): FrontendErrorBoundaryState {
    return { mappedError: mapBrowserErrorToCatalog(error) };
  }

  /** React calls this next, and tells which part of the page it was. */
  componentDidCatch(error: unknown, info: ErrorInfo): void {
    const report = this.props.onError ?? reportToConsole;
    report(mapBrowserErrorToCatalog(error), { componentStack: info.componentStack });
  }

  /** Draws the children again, in case the problem has passed. */
  private readonly reset = (): void => this.setState({ mappedError: null });

  /** Shows the notice or the children. */
  render(): ReactNode {
    const { mappedError } = this.state;
    return mappedError ? <ErrorNotice error={mappedError} onRetry={this.reset} /> : this.props.children;
  }
}
