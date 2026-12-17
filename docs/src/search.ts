export interface Section {
  id: string;
  title: string;
  category: string;
  content: string;
  terms: string[];
  aliases?: string[];
}

// Keep the search payload out of ordinary page loads. The three indices can
// download in parallel and are also embedded in the single-file reader.
export async function loadSearch(): Promise<Section[]> {
  const [guides, reference, packages] = await Promise.all([
    import("./generated/search-guides.json"),
    import("./generated/search-reference.json"),
    import("./generated/search-packages.json"),
  ]);
  return [...guides.default, ...reference.default, ...packages.default];
}

// Prefer a declaration over a paragraph mentioning it. Resolve a package
// qualifier first so that React and Solid's ListProps never get conflated.
export function ranked(sections: readonly Section[], input: string): Section[] {
  const text = input.toLowerCase().trim().replace(/\s+/g, " ");
  if (!text) return sections.filter(section => !section.category);
  const pkg = /^@foreign-views\/([\w/-]+)[.# ](.+)$/.exec(text);
  const scope = pkg && "api-packages-" + pkg[1].replaceAll("/", "-") + "--";
  const query = pkg ? pkg[2] : text;
  const words = query.split(" ");

  function score(section: Section) {
    const { id } = section;
    if (scope && !id.startsWith(scope)) return 0;
    const api = id.startsWith("api-");
    const name = section.title.toLowerCase();
    const category = section.category.toLowerCase();
    if (section.aliases?.some(term => term.toLowerCase() === query)) return 20;
    if (name === query) {
      if (api) return id.includes("--") ? 15 : 18;
      return section.category ? 11 : 12;
    }
    const terms = section.terms.map(term => term.toLowerCase());
    const exact = terms.filter(term => term === query).length;
    if (api) {
      const parent = category.replace(/^@foreign-views\//, "");
      if (parent + "." + name === query || parent + " " + name === query) return 17;
      if (exact && /[.@]/.test(query)) return 16;
      if (exact && !id.includes("--")) return 10;
    }
    if (name.includes(query)) return 9;
    if (exact) return 8 + exact / (exact + 1);
    if (terms.some(term => term.startsWith(query))) return 6;

    const content = section.content.toLowerCase();
    if (content.includes(query)) return 4;
    const body = [name, category, ...terms, content].join(" ");
    return words.every(word => body.includes(word)) ? 2 : 0;
  }

  return sections.map(section => ({ section, score: score(section) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(result => result.section);
}
