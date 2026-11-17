// Zapfault for React: everything @zapfault/browser has, plus React's own
// error handling, so an error that breaks a component is reported with the
// component stack (which components it happened in).

import { captureUnhandled } from "@zapfault/browser";
import { Component, type ErrorInfo, type ReactNode } from "react";

export * from "@zapfault/browser";

export interface ErrorBoundaryProps {
  children?: ReactNode;
  /** Shown instead of the children after an error: an element, or a function given the error and a way to try again. */
  fallback?: ReactNode | ((props: { error: unknown; resetError: () => void }) => ReactNode);
  /** Called once the error is reported, with its event ID (undefined when the SDK is off). */
  onError?: (error: unknown, componentStack: string, eventId: string | undefined) => void;
}

interface State {
  failed: boolean;
  error: unknown;
}

/**
 * Reports an error thrown while rendering its children, then shows fallback
 * (nothing without one). With a fallback the error counts as handled.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = { failed: false, error: undefined };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    const stack = info.componentStack ?? "";
    const eventId = capture(error, stack, this.props.fallback !== undefined);
    this.props.onError?.(error, stack, eventId);
  }

  resetError = (): void => {
    this.setState({ failed: false, error: undefined });
  };

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { fallback } = this.props;
    return typeof fallback === "function"
      ? fallback({ error: this.state.error, resetError: this.resetError })
      : (fallback ?? null);
  }
}

/**
 * For React 19's createRoot and hydrateRoot options, so errors React handles
 * itself are reported with their component stack:
 * `createRoot(el, { onUncaughtError: reactErrorHandler(), onCaughtError: reactErrorHandler() })`.
 * callback runs after, as React's own handler would have.
 */
export function reactErrorHandler(
  callback?: (error: unknown, info: { componentStack?: string }) => void,
): (error: unknown, info: { componentStack?: string }) => void {
  return (error, info) => {
    capture(error, info?.componentStack ?? "", false);
    callback?.(error, info);
  };
}

function capture(error: unknown, componentStack: string, handled: boolean): string | undefined {
  return captureUnhandled(error, "react", handled, (event) => {
    if (componentStack)
      event.contexts = { ...event.contexts, react: { componentStack: componentStack.trim() } };
  });
}
