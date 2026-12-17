import { GuideLink } from "../components/GuideLink";
import { LibraryExamples, LibrarySteps } from "../components/Library";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";
import { menu, search } from "../generated/library.json";

export default function MailGuide() {
  return (
    <article id="mail-guide">
      <h1>Build a Mail sidebar</h1>
      <p>Keep a folder open across searches in a small Library window. Then use the Mail demo to add a message list, route a command to the right mailbox and undo the change.</p>

      <h2 id="keep-folders-open">Keep folders open during search</h2>
      <p>What happens to your selection when a search hides the entire folder? Use <strong>Next</strong> or the arrow keys on the controls to step through five native macOS screenshots. Click any screenshot to enlarge it.</p>
      <LibrarySteps />
      <p>The arrow changes <code>expanded</code>. Selecting a row triggers <code>onPress</code> and your app decides which row gets <code>selected</code>. Hiding the whole sidebar is a separate operation controlled by <code>Sidebar.collapsed</code>.</p>
      <p>AppKit starts a <code>SidebarSection</code> open and a nested <code>SidebarItem</code> closed. Use <code>defaultExpanded</code> to change the initial value. For a row that can leave the tree, keep the value in your app. Pass it to <code>expanded</code> and store the boolean from <GuideLink id="api-components-sidebar-item--onExpandedChange"><code>SidebarItem.onExpandedChange</code></GuideLink>.</p>

      <h2 id="library-code">Run the Library example</h2>
      <p>Complete <GuideLink id="setup">setup</GuideLink> and choose one renderer. Each version places a <code>Toolbar</code>, a <code>Sidebar</code> and a <code>SplitPane</code> inside the window’s single <code>SplitView</code> root. AppKit turns the toolbar’s <code>TextField</code> into a native search field. Press <kbd>⌘ F</kbd> to focus it.</p>
      <LibraryExamples />
      <p>React and Solid store the disclosure and selection above the conditional row. In plain TypeScript, the navigation constructors take children first and options second. The AppKit example keeps the Books object, updates it with <code>books.set</code> and reattaches it with <code>sidebar.setChildren</code>.</p>
      <p><strong>Try the reverse.</strong> Select Books, collapse it, type <code>audio</code> and clear the filter. Books should stay closed. If it always reopens, check for a hardcoded <code>expanded</code> value. With several folders, store a boolean per stable folder ID so reordering the list preserves each folder’s own setting.</p>

      <h2 id="mail-navigation">Add a message list and reader</h2>
      <p>Close Library. From the SDK checkout root, open the <GuideLink id="mail">Mail demo</GuideLink>. All its messages are local samples. Leave the simulated download pending for the next exercise.</p>
      <Snippet>{`bun run dev mail`}</Snippet>
      <Screenshot name="Mail" file="mail-window.jpg" width={1680} height={1054}
        alt="Mail has a Favorites sidebar, two inbox messages and an empty reader beneath a shared toolbar." />
      <ol>
        <li>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/App.tsx">App.tsx</a>, follow the two <code>SplitPane</code> children. The first starts at 400 points and holds the list. The second holds the reader or draft editor. Drag the divider and select a message to see the width persist.</li>
        <li>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/controls.tsx">MailToolbar</a>, each <code>Divider</code> follows a split boundary. Use <code>ToolbarGroup</code> to keep related actions together. Press <kbd>⌃ ⌘ S</kbd> twice to hide and show the sidebar.</li>
        <li>Expand All Inboxes in Favorites. The Work inbox also appears inside the Work section. In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/Mailboxes.tsx">Mailboxes.tsx</a>, <code>fromFavorites</code> tracks which copy you selected. AppKit manages row disclosure while Mail controls the visibility of the whole sidebar.</li>
      </ol>

      <h2 id="mail-target">Act on another mailbox</h2>
      <p>Place a <GuideLink id="menus">context menu</GuideLink> directly inside the <code>SidebarItem</code>. In <a href={menu.href}>Mail’s row builder</a>, each action captures that row’s mailbox as <code>box</code>. The menu disables the read action when the mailbox has no unread messages.</p>
      <Snippet file={menu.file} excerpt>{menu.code}</Snippet>
      <p>Try this with a fresh Mail window. You’ll mark a different inbox as read while keeping your current message open.</p>
      <ol>
        <li>Under Favorites, expand <strong>All Archive</strong> and choose <strong>Personal</strong>. Press <kbd>⌘ F</kbd>, search for <code>nina</code> and open the first <strong>A new reading list</strong> message.</li>
        <li>Expand <strong>All Inboxes</strong>. Right-click its <strong>Work</strong> row and choose <strong>Mark All as Read</strong>. The unread badge disappears. The search still says <code>nina</code> and the reader still shows Nina Park’s message.</li>
        <li>Click <strong>Undo</strong> under the message to bring back the unread count. To open the same menu from the keyboard, focus a sidebar row and press <kbd>⇧ F10</kbd>. The row also supports the VoiceOver Show Menu action.</li>
      </ol>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/WindowSidebar.swift">native outline view</a> opens the menu attached to the clicked row. Its handler dispatches <code>{`{ type: "markRead", box }`}</code> with that mailbox’s folder and account. The toolbar omits <code>box</code>, so the same command during a search applies only to matching messages.</p>

      <h2 id="mail-undo">Move focus and undo an edit</h2>
      <p>Place a single search field in the <a href={search.href}>window toolbar</a>. Update the query on each edit. When the user presses Return, send a focus command through the AppKit list’s ref. The optional ref is empty when the list has no matches.</p>
      <Snippet file={search.file} excerpt>{search.code}</Snippet>
      <ol>
        <li>Select <strong>All Inboxes</strong> and click <strong>Downloading Messages</strong> at the bottom of the sidebar. The inbox grows to 145 messages. Open one and choose <strong>… → Use AppKit List</strong> above the list. The reader keeps the same message.</li>
        <li>Press <kbd>⌘ F</kbd>, type <code>miller</code> and press Return. The <code>focusList</code> callback runs <code>table.current?.command("focus")</code>. Select Robin Miller’s message. Clear the search and press <kbd>⌘ L</kbd> to move through the full list with the arrow keys.</li>
        <li>With an inbox message selected, click <strong>Archive</strong> and press <kbd>⌘ Z</kbd>. Check that the message and selection return. Scroll away and choose <strong>… → Show Selected Message</strong> to reveal the row by ID.</li>
      </ol>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/model.ts">mail reducer</a> keeps a single snapshot before an edit. The snapshot includes the selected ID, mailbox, query and sort order. A new search clears selection. Switching the list implementation leaves that state alone.</p>

      <h2 id="mail-lists">Choose a list</h2>
      <dl>
        <dt><GuideLink id="windowing">List</GuideLink></dt>
        <dd>For custom JSX rows with a fixed height, give the renderer a stable key. Mail uses <code>message.id</code> and an 80-point row. Store lasting selection above the rows so it survives scrolling.</dd>
        <dt><code>FixedRows</code></dt>
        <dd>Use the underlying primitive when you want to supply the visible slice yourself. Follow <code>onRange</code> and pass the absolute index of the first mounted row. See the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/react/src/list.tsx">React implementation</a>.</dd>
        <dt><GuideLink id="mail-appkit">AppKit summary list</GuideLink></dt>
        <dd>Use <code>summaryList</code> for reusable native cells with two lines, a timestamp, flags and keyboard selection. Mail’s <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/table.ts">data source</a> sends marks separately and increments the revision when lines or order change. An action from an older revision is ignored.</dd>
        <dt><GuideLink id="native-table">NSTableView</GuideLink></dt>
        <dd>Choose a table for multiple columns, local filtering and edits by key. Use a <GuideLink id="native-pages">paged table</GuideLink> when loading all records up front would cost too much memory.</dd>
      </dl>

      <h2 id="mail-verify">Check the result</h2>
      <p>Close the demo. Run these checks from the SDK checkout root. The first two commands run in memory. The last builds the Swift host and exercises native windows offscreen.</p>
      <Snippet>{`bun docs/library/check.ts
bun test ./apps/mail/tests ./packages/core/tests/navigation.test.tsx
bun run check:mail`}</Snippet>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/docs/library/check.ts">Library check</a> compares 11 states across three renderers. It sends a late event to a removed row and verifies that the restored folder stays open. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/App.test.tsx">mailbox tests</a> check the reader and command target. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/table.test.tsx">list tests</a> cover changes to selection and stale actions.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/navigation.test.tsx">Renderer parity</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsNativeTests/WindowNavigationTests.swift">Native focus and menu tests</a> · <GuideLink id="inspector">Inspect your own window</GuideLink></p>
    </article>
  );
}
