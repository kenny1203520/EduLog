/**
 * Full page loads in and out of tutorial mode. A separate module so tests
 * can replace it without touching window.location.
 */
export const pageNavigation = {
  assign(href: string) { window.location.assign(href) },
}
