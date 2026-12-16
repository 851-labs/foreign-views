/** A command shortcut always includes Command. Prefix the key with shift+,
 * option+ or control+ for extra modifiers, for example "shift+s". */
export type AppCommand = {
  id: string;
  title: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  onPress(): void;
};
export type AppMenu = { title: string; items: readonly (AppCommand | AppMenu | "separator")[] };
export type MenuBar = readonly AppMenu[];

const reserved = new Set(["0:q", "0:w", "0:m", "0:x", "0:c", "0:v", "0:a", "0:z", "1:z"]);
const flags = { shift: 1, option: 2, control: 4 } as const;
function shortcut(input: string, shortcuts: Set<string>) {
  if (typeof input !== "string") throw TypeError("Expected a menu shortcut");
  const parts = input.split("+");
  const key = parts.pop()!;
  if (!/^[a-z0-9,./=\[\]-]$/.test(key)) throw TypeError("Use one lowercase menu shortcut key");
  let modifiers = 0;
  for (const part of parts) {
    const flag = flags[part as keyof typeof flags];
    if (!Object.hasOwn(flags, part) || flag & modifiers) throw TypeError("Invalid menu modifier " + part);
    modifiers |= flag;
  }
  const identity = modifiers + ":" + key;
  if (reserved.has(identity) || shortcuts.has(identity)) throw TypeError("Reserved or duplicate menu shortcut " + input);
  shortcuts.add(identity);
  return { key, modifiers };
}

function title(input: string) {
  if (typeof input !== "string" || !input.trim().length || input.length > 160 ||
      /[\u0000-\u001f\u007f]/.test(input)) throw TypeError("Invalid menu title");
  return input;
}

type Prepared = { spec: string; encoded: string; generation: number; handlers: Map<string, () => void> };

/** Keep live functions on the worker. A new closure for an otherwise identical
 * command does not rebuild the menu, and a rejected update keeps its old actions. */
export class MenuOwner {
  private generation = 0;
  private pending?: Prepared;
  private accepted?: Prepared;

  prepare(input: MenuBar | undefined) {
    if (input === undefined || Array.isArray(input) && input.length === 0) {
      this.pending = undefined;
      return;
    }
    if (!Array.isArray(input) || input.length > 16) throw TypeError("Expected up to 16 menus");
    const handlers = new Map<string, () => void>();
    const ids = new Set<string>(), shortcuts = new Set<string>(), names = new Set(["Edit", "Window"]);
    let total = 0;
    function group(menu: AppMenu, depth: number): object {
      if (!menu || depth > 5 || !Array.isArray(menu.items) || !menu.items.length || menu.items.length > 256 ||
          "onPress" in menu || "shortcut" in menu || "id" in menu) throw TypeError("Invalid submenu or nesting");
      const name = title(menu.title);
      if (!depth) {
        if (names.has(name)) throw Error("Duplicate or system menu " + name);
        names.add(name);
      }
      const items = menu.items.map(item => {
        if (++total > 256) throw RangeError("Menu bar exceeds 256 items");
        if (item === "separator") return null;
        if (!item || typeof item !== "object") throw TypeError("Invalid menu command");
        if ("items" in item) return group(item, depth + 1);
        const { id, checked, disabled, onPress } = item;
        if (typeof id !== "string" || !/^[A-Za-z][A-Za-z0-9_.-]{0,95}$/.test(id) || ids.has(id))
          throw TypeError("Expected a unique menu command ID");
        if (typeof onPress !== "function" || checked !== undefined && typeof checked !== "boolean" ||
            disabled !== undefined && typeof disabled !== "boolean") throw TypeError("Invalid menu command " + id);
        ids.add(id);
        if (!disabled) handlers.set(id, onPress);
        const keys = item.shortcut === undefined ? {} : shortcut(item.shortcut, shortcuts);
        return { id, title: title(item.title), ...keys, disabled: !!disabled, checked: !!checked };
      });
      return { title: name, items };
    }
    const spec = JSON.stringify(input.map(m => group(m, 0)));
    const generation = this.accepted?.spec === spec ? this.accepted.generation : ++this.generation;
    const encoded = '{"generation":' + generation + ',"menus":' + spec + '}';
    if (new TextEncoder().encode(encoded).length > 128 * 1024) throw RangeError("Menu bar exceeds 128 KiB");
    this.pending = { spec, generation, encoded, handlers };
    return encoded;
  }
  accept() { this.accepted = this.pending; }
  dispatch(id: string, generation: number) {
    if (this.accepted?.generation === generation) this.accepted.handlers.get(id)?.();
  }
}
