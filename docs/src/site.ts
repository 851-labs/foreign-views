export const origin = "https://foreign-views-docs.851.workers.dev";
export const home = "quickstart";
export const repository = "https://github.com/851-labs/foreign-views";
export const codeLink = (source: string) => repository + "/blob/main/" + source;
export function pathOf(path: string) {
  return path === home ? "/" : "/" + path;
}

export function markdownPath(path: string) {
  return pathOf(path) + ".md";
}

// The standalone reader keys a member by page. Web URLs can use a short fragment.
export function fragmentOf(id: string) {
  const split = id.indexOf("--");
  return split === -1 ? id : id.slice(split + 2);
}
