type HeaderReader = { get(name: string): string | null };

export function requestOrigin(headers: HeaderReader, fallback: string): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (host === null) {
    return fallback;
  }
  const protocol = headers.get("x-forwarded-proto") ?? new URL(fallback).protocol.replace(":", "");
  return `${protocol}://${host}`;
}
