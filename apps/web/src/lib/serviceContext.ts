import { unslugify } from '../data/slugHelpers';

/**
 * The service a visitor was looking at when they opened the "Get matched" form, taken from the page they are on
 * (e.g. /services/personal-care -> "Personal Care"). Choosing a support on the form is optional, so when none
 * is chosen the request is matched on this instead.
 */
export function serviceContextFromPath(pathname: string): string | undefined {
  const match = pathname.match(/^\/services\/([a-z0-9-]+)/i);
  return match ? unslugify(match[1]).slice(0, 80) : undefined;
}
