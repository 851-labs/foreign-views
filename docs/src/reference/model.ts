// Data only. The site and the offline reader render exactly the same records.
export type ReferenceGroup = "Components" | "AppKit" | "Packages" | "Swift" | "Commands" | "Configuration";

export type Link = { title: string } & (
  | { id: string }               // Guide, reference page, or member anchor
  | { source: string }           // Repository-relative path, optionally with #L12-L18
  | { url: string }              // External HTTPS resource
);

export type Example = {
  title?: string;
  code: string;
  language?: "tsx" | "ts" | "swift" | "json" | "sh";
  note?: string;
  source?: string;
};

export interface ApiEntry {
  key: string;                 // unique within page, [A-Za-z0-9_-]+
  name: string;                // human-facing name
  role?: string;               // e.g. Required, Callback, Method, Type
  signature?: string;
  summary: string;             // prose accepts inline backticks
  details?: string[];          // short paragraphs, inline backticks
  source?: string;
  terms?: string[];            // aliases, qualified names etc, in addition to name
  imports?: string[];          // actual import statements or paths
  examples?: Example[];
  links?: Link[];
  members?: ApiEntry[];        // child IDs inherit parent key and two dashes
}

export interface ApiPage {
  path: string;                // e.g. api/components/sidebar-item, no leading slash
  group: ReferenceGroup;
  title: string;
  summary: string;
  source?: string;
  details?: string[];
  imports?: string[];
  terms?: string[];
  context?: string[];          // optional compact labels e.g. "React", "Solid"
  provider?: {
    name: "SwiftUI" | "AppKit" | "Metal" | "Core";
    source?: string;           // Native implementation, separate from the props declaration
    exports: { title: string; id: string }[];
  };
  links?: Link[];
  examples?: Example[];
  shared?: { id: string; name: string }[];
  sections: { key: string; title: string; summary?: string; entries: ApiEntry[] }[];
}

export const pageId = (path: string) => path.replaceAll("/", "-");
export const memberId = (parent: string, key: string) => parent + "--" + key;
