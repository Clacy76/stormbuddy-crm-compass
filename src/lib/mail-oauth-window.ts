export const MAIL_OAUTH_POPUP_FEATURES = "popup,width=600,height=720";

type OpenWindow = (url: string, target: string, features: string) => Window | null;

/**
 * Opens a new top-level browsing context synchronously during the user's click.
 * Do not add noopener: the same-origin return page posts a one-time code to this
 * opener, which then exchanges it server-side. Provider authorization is never
 * navigated into the embedded app iframe.
 */
export function openMailOAuthWindow(
  open: OpenWindow = (url, target, features) => window.open(url, target, features),
): Window | null {
  return open("about:blank", "_blank", MAIL_OAUTH_POPUP_FEATURES);
}
