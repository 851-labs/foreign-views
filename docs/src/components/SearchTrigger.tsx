import { Dialog } from "@base-ui/react/dialog";

// A local filter can hand its query to the same dialog as the global shortcut.
export const searchDialog = Dialog.createHandle();

export function SearchTrigger({ query, ...props }: Dialog.Trigger.Props & { query: string }) {
  return <Dialog.Trigger {...props} handle={searchDialog} data-search-query={query} />;
}
