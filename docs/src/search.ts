export interface Section {
  id: string;
  title: string;
  category: string;
  content: string;
  terms: string[];
  aliases?: string[];
  canonical?: string;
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
  const text = input.trim().replace(/\s+/g, " ");
  if (!text) return sections.filter(section => !section.category);
  const pkg = /^@foreign-views\/([\w/-]+)[.# ](.+)$/i.exec(text);
  const scope = pkg && "api-packages-" + pkg[1].toLowerCase().replaceAll("/", "-") + "--";
  const symbol = pkg ? pkg[2] : text;
  const query = symbol.toLowerCase();
  // Match "right-click" and "right click" without splitting flags or API names.
  const task = query.replace(/(\w)[-\u2011](?=\w)/g, "$1 ");
  const words = task.split(" ");

  function score(section: Section) {
    const { id } = section;
    if (scope) {
      if (!id.startsWith(scope)) return 0;
      // Match the declared path before inherited aliases or case-folded names
      // such as @foreign-views/core.Binding and @foreign-views/core.binding.
      const path = section.category.startsWith("@foreign-views/") ? section.title : section.category + "." + section.title;
      if (path === symbol) return 22;
      if (path.toLowerCase() === query) return 21;
    }
    const api = id.startsWith("api-");
    const name = section.title.toLowerCase();
    const category = section.category.toLowerCase();
    const aliases = section.aliases?.map(term => term.toLowerCase());
    if (api && aliases?.includes(query)) return 20;
    if (!api && aliases?.includes(task)) return 16;
    if (name === query) {
      if (api && !id.includes("--")) return 18;
      if (api) return section.title === symbol ? 15 : 14;
      return section.category ? 11 : 12;
    }
    const terms = section.terms.map(term => term.toLowerCase());
    const exact = terms.filter(term => term === query).length;
    if (api) {
      const parent = category.replace(/^@foreign-views\//, "");
      if (parent + "." + name === query || parent + " " + name === query) return 19;
      if (exact && /[.@]/.test(query)) return 17;
      if (exact && !id.includes("--")) return 10;
    } else if (aliases?.some(phrase => phrase.includes(" ") && ` ${task} `.includes(` ${phrase} `))) {
      return 10;
    }
    // Give "CLI commands" priority over an incidental match in "clicked".
    if (!category && name.split(" ").includes(query)) return 10;
    if (name.includes(query)) return 9;
    if (exact) return 8 + exact / (exact + 1);
    if (!api && aliases?.some(term => term.startsWith(task))) return 7;
    if (terms.some(term => term.startsWith(query))) return 6;
    if (api && words.every(word => name.includes(word) || terms.some(term => term.includes(word)))) return 5;

    const content = section.content.toLowerCase();
    if (content.includes(query)) return 4;
    const body = [name, category, ...terms, content].join(" ");
    return words.every(word => body.includes(word)) ? 2 : 0;
  }

  // Prefer original declarations on a tie. An explicit package still wins.
  const matches = sections.map(section => ({ section, score: score(section) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || Number(!!a.section.canonical) - Number(!!b.section.canonical));
  const results = new Map<string, Section>();
  const components = new Set<string>();
  for (const { section } of matches) {
    // A component already covers its JSX imports. Skip lower-ranked copies
    // of that name in package indexes, never an explicit package lookup.
    if (section.id.startsWith("api-components-") && !section.id.includes("--")) components.add(section.title);
    if (section.id.startsWith("api-packages-") && components.has(section.title)) continue;
    const target = section.canonical ?? section.id;
    if (!results.has(target)) results.set(target, section);
  }
  return [...results.values()];
}
