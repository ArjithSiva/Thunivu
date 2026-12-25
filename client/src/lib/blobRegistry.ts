const activeObjectUrls = new Set<string>();

export function registerObjectUrl(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  activeObjectUrls.add(url);
  return url;
}

export function revokeObjectUrl(url: string | null | undefined): void {
  if (!url) return;
  if (activeObjectUrls.has(url)) {
    activeObjectUrls.delete(url);
  }
  try {
    URL.revokeObjectURL(url);
  } catch {
    // ignore
  }
}

export function revokeAllObjectUrls(): void {
  for (const url of activeObjectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  activeObjectUrls.clear();
}
