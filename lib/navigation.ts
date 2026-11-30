/**
 * Full-page navigation to an external URL (platform consent pages). Wrapped so tests can
 * observe it without touching window.location.
 */
export function navigateToExternal(url: string): void {
  if (interceptor?.(url)) return;
  window.location.assign(url);
}

/** Navigates without asking any interceptor again (used once an interceptor has confirmed the navigation). */
export function continueToExternal(url: string): void {
  window.location.assign(url);
}

/** Returns true when it takes over the navigation (and later calls {@link continueToExternal} or cancels). */
type ExternalNavigationInterceptor = (url: string) => boolean;

let interceptor: ExternalNavigationInterceptor | null = null;

/**
 * Lets one mounted component step in before the browser leaves for a platform's consent page (the Facebook Page
 * reminder). Returns the function that removes it again.
 */
export function setExternalNavigationInterceptor(next: ExternalNavigationInterceptor): () => void {
  interceptor = next;
  return () => {
    if (interceptor === next) interceptor = null;
  };
}
