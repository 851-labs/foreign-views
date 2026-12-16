export const origin = "https://foreign-views-docs.851.workers.dev";
export const home = "overview";

export function pathOf(guide: string) {
  return guide === home ? "/" : "/" + guide;
}
