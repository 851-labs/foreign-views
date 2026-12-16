export interface Section {
  id: string;
  title: string;
  category: string;
  content: string;
  terms: string[];
}

// Keep the order of the guide for ties. An empty query lists just the topics.
export function ranked(sections: readonly Section[], input: string): Section[] {
  const query = input.toLowerCase().trim();
  if (!query) return sections.filter(section => !section.category);

  const words = query.split(/\s+/);
  function score(section: Section): number {
    const name = section.title.toLowerCase();
    if (name === query) return section.category ? 11 : 12;
    if (name.includes(query)) return 9;

    const terms = section.terms.map(term => term.toLowerCase());
    const exact = terms.filter(term => term === query).length;
    if (exact) return 8 + exact / (exact + 1);
    if (terms.some(term => term.startsWith(query))) return 6;

    const content = section.content.toLowerCase();
    if (content.includes(query)) return 4;
    const text = [name, section.category.toLowerCase(), content].join(" ");
    return words.every(word => text.includes(word)) ? 2 : 0;
  }

  return sections.map(section => ({ section, score: score(section) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(result => result.section);
}
