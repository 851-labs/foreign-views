import { GuideLink } from "../components/GuideLink";
import { LibraryExamples, LibrarySteps } from "../components/Library";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";
import { menu, search } from "../generated/library.json";

export default function MailGuide() {
  return (
    <article id="mail-guide">
      <h1>Sidebars &amp; menus</h1>
      <p>Mark the Work inbox as read from its right-click menu while a Personal message stays open. Then build a searchable sidebar that remembers which folders you expanded.</p>

      <h2 id="edit-mail-menu">Edit a native context menu</h2>
      <p>After <GuideLink id="setup">setting up the SDK checkout</GuideLink>, run the <GuideLink id="mail">Mail example</GuideLink> from its root. All messages are local samples.</p>
      <Snippet>bun run dev mail</Snippet>
      <p>Open Robin Miller’s message in <strong>All Inboxes</strong>. You’ll start with two messages. The preview shows all 145 after the simulated download. Leave it pending for now.</p>
      <Screenshot name="Mail" file="mail-inbox.png" width={3024} height={1898}
        alt="Mail with 145 sample messages in All Inboxes and Robin Miller’s message open in the reader." />
      <p>Right-click <strong>All Inboxes</strong>, look for <strong>Open Mailbox</strong> and press <kbd>Esc</kbd>. In <a href={menu.href}>apps/mail/src/Mailboxes.tsx</a>, the row builder puts a <GuideLink id="api-components-menu--variant"><code>Menu variant="context"</code></GuideLink> directly inside each <GuideLink id="api-components-sidebar-item"><code>SidebarItem</code></GuideLink>.</p>
      <Snippet file={menu.file} excerpt>{menu.code}</Snippet>
      <p>Change <code>Open Mailbox</code> to <code>Open Folder</code> and save. Right-click the row again. <GuideLink id="refresh">Fast Refresh</GuideLink> updates the label while your message stays open. Press <kbd>Esc</kbd> to dismiss the menu.</p>

      <h2 id="mail-target">Act on the clicked mailbox</h2>
      <p>In the <GuideLink id="mail">Mail example</GuideLink>, expand <strong>All Archive</strong> under Favorites, choose <strong>Personal</strong> and open a message. Expand <strong>All Inboxes</strong> and right-click its <strong>Work</strong> row. Choose <strong>Mark All as Read</strong>. The Work badge disappears while Personal stays selected. Click <strong>Undo</strong> to restore the badge. Each <GuideLink id="api-components-sidebar-item"><code>SidebarItem</code></GuideLink> captures its own folder and account in <code>box</code>.</p>
      <p>Clicking the row or choosing its first menu command calls <code>open</code> to change the selection. <strong>Mark All as Read</strong> sends the captured mailbox directly to the reducer, leaving the current reader and search untouched.</p>
      <p>For keyboard access, focus the sidebar and press <kbd>⇧ F10</kbd> to open the <em>selected</em> row’s menu. The VoiceOver Show Menu action also works on a sidebar row.</p>
      <p>If the wrong mailbox changes, check the event in <GuideLink id="edit-mail-menu">the row’s menu</GuideLink>. The <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/src/ForeignViewsNative/WindowSidebar.swift">native outline view</a> opens the clicked row’s menu. Sending <code>{`{ type: "markRead", box }`}</code> targets that whole mailbox. Omitting <code>box</code> applies the command to the current search results, as it does in the toolbar. The menu disables the command when the row’s unread count reaches zero.</p>

      <h2 id="test-mail-menu">Test the menu change</h2>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/App.test.tsx#L74-L112">Mail tests</a> find commands by their visible labels. In <code>apps/mail/tests/App.test.tsx</code>, change both occurrences of <code>Open Mailbox</code> to <code>Open Folder</code>. Run the tests in another terminal at the checkout root.</p>
      <Snippet>bun test ./apps/mail/tests</Snippet>
      <p>The tests open a mailbox, search it, mark a different inbox as read and verify that the selection, search and reader survive. They run without a window. Restore the original label in both files when you finish.</p>

      <h2 id="mail-navigation">Add a message list and reader</h2>
      <p>Follow the three columns in the <GuideLink id="mail">Mail example</GuideLink>. The sidebar tracks the open mailbox. The list and reader share the selected message ID.</p>
      <ol>
        <li>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/App.tsx">App.tsx</a>, follow the two <code>SplitPane</code> children. The first starts at 400 points and holds the list. The second holds the reader or draft editor. Drag the divider and select a message to see the width persist.</li>
        <li>In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/controls.tsx">MailToolbar</a>, each <code>Divider</code> follows a split boundary. Use <code>ToolbarGroup</code> to keep related actions together. Press <kbd>⌃ ⌘ S</kbd> twice to hide and show the sidebar.</li>
        <li>Compare Work under All Inboxes in Favorites with Inbox inside the Work section. In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/Mailboxes.tsx">Mailboxes.tsx</a>, <code>fromFavorites</code> tracks which copy you selected. AppKit manages row disclosure while Mail controls the visibility of the whole sidebar.</li>
      </ol>

      <h2 id="mail-undo">Move focus and undo an edit</h2>
      <p>Place a single search field in the <a href={search.href}>window toolbar</a>, as in <GuideLink id="window-toolbar">Windows &amp; toolbars</GuideLink>. Update the query on each edit. When the user presses Return, send a focus command through the AppKit list’s ref. The optional ref is empty when the list has no matches.</p>
      <Snippet file={search.file} excerpt>{search.code}</Snippet>
      <ol>
        <li>Clear the search, select <strong>All Inboxes</strong> and click <strong>Downloading Messages</strong> at the bottom of the sidebar. The inbox grows to 145 messages. Open one and choose <strong>… → Use AppKit List</strong> above the list. The reader keeps the same message.</li>
        <li>Press <kbd>⌘ F</kbd>, type <code>miller</code> and press Return. The <code>focusList</code> callback runs <code>table.current?.command("focus")</code>. Select Robin Miller’s message, then clear the search. The selection clears too. Press <kbd>⌘ L</kbd> and use an arrow key to select a message in the full inbox.</li>
        <li>With an inbox message selected, click <strong>Archive</strong> and press <kbd>⌘ Z</kbd>. Check that the message and selection return. Scroll away and choose <strong>… → Show Selected Message</strong> to reveal the row by ID.</li>
      </ol>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/model.ts">mail reducer</a> keeps a single snapshot before an edit. The snapshot includes the selected ID, mailbox, query and sort order. A new search clears selection. Switching the list implementation leaves that state alone.</p>

      <h2 id="mail-lists">Choose a list</h2>
      <dl>
        <dt><GuideLink id="windowing">List</GuideLink></dt>
        <dd>For custom JSX rows with a fixed height, give the renderer a stable key. Mail uses <code>message.id</code> and an 80-point row. Store lasting selection above the rows so it survives scrolling.</dd>
        <dt><code>FixedRows</code></dt>
        <dd>Use the underlying primitive when you want to supply the visible slice yourself. Follow <code>onRange</code> and pass the absolute index of the first mounted row. See the <a href="https://github.com/851-labs/foreign-views/blob/main/packages/swiftui/src/react-list.tsx">React implementation</a>.</dd>
        <dt><GuideLink id="mail-appkit">AppKit summary list</GuideLink></dt>
        <dd>Use <code>summaryList</code> for reusable native cells with two lines, a timestamp, flags and keyboard selection. Mail’s <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/src/table.ts">data source</a> sends marks separately and increments the revision when lines or order change. An action from an older revision is ignored.</dd>
        <dt><GuideLink id="native-table">NSTableView</GuideLink></dt>
        <dd>Choose a table for multiple columns, local filtering and edits by key. Use a <GuideLink id="native-pages">paged table</GuideLink> when loading all records up front would cost too much memory.</dd>
      </dl>

      <h2 id="keep-folders-open">Keep folders open during search</h2>
      <p>Close Mail and try the smaller Library example. Its search temporarily removes a folder from the sidebar. Use <strong>Next</strong> or the arrow keys on the controls to step through five native macOS screenshots. Click any screenshot to enlarge it.</p>
      <LibrarySteps />
      <p>The disclosure arrow changes <code>expanded</code>. A click on the label triggers <GuideLink id="api-components-sidebar-item--onPress"><code>onPress</code></GuideLink>. Store the clicked ID and derive <code>selected</code> from it. Hiding the whole sidebar is a separate operation controlled by <code>Sidebar.collapsed</code>.</p>
      <p>AppKit starts a <code>SidebarSection</code> open and a nested <code>SidebarItem</code> closed. Use <code>defaultExpanded</code> to change the initial value. For a row that can leave the tree, keep the value in your app. Pass it to <code>expanded</code> and store the boolean from <GuideLink id="api-components-sidebar-item--onExpandedChange"><code>SidebarItem.onExpandedChange</code></GuideLink>.</p>

      <h2 id="library-code">Run the Library example</h2>
      <p>Choose one renderer and follow its instructions in the <GuideLink id="setup">SDK checkout</GuideLink>. Each version places a <code>Toolbar</code>, a <code>Sidebar</code> and a <code>SplitPane</code> inside the window’s single <code>SplitView</code> root. AppKit turns the toolbar’s <code>TextField</code> into a native search field. Press <kbd>⌘ F</kbd> to focus it.</p>
      <LibraryExamples />
      <p>React and Solid store the disclosure and selection above the conditional row. In plain TypeScript, the navigation constructors take children first and options second. The AppKit example keeps the Books object, updates it with <code>books.set</code> and reattaches it with <code>sidebar.setChildren</code>.</p>
      <p><strong>Try the reverse.</strong> Select Books, collapse it, type <code>audio</code> and clear the filter. Books should stay closed. If it always reopens, check for a hardcoded <code>expanded</code> value. With several folders, store a boolean per stable folder ID so reordering the list preserves each folder’s own setting.</p>

      <h2 id="menus">Show the active menu command</h2>
      <p>For a menu that opens on click, omit <code>variant="context"</code>. Try <GuideLink id="buttons">Playback.tsx</GuideLink>. Choose <strong>1.5×</strong> from Speed and reopen the menu. Each button derives <GuideLink id="api-components-button--selected"><code>selected</code></GuideLink> from one value, so only the current speed has a checkmark.</p>
      <p>Keep the selection in the parent. Each command sets the speed to its own rate. The next render updates both the <GuideLink id="api-components-menu">menu label</GuideLink> and the checkmark. For a right-click menu on a custom row, place the context menu directly inside its <GuideLink id="api-components-action"><code>Action</code></GuideLink> and capture the row ID just as Mail captures <code>box</code>.</p>

      <h2 id="mail-verify">Check the result</h2>
      <p>Close any open demo windows. Run these checks from the SDK checkout root. The first two commands run in memory. The last builds the Swift host and exercises native windows offscreen.</p>
      <Snippet>{`bun docs/library/check.ts
bun test ./apps/mail/tests ./packages/core/tests/navigation.test.tsx
bun run check mail`}</Snippet>
      <p>The <a href="https://github.com/851-labs/foreign-views/blob/main/docs/library/check.ts">Library check</a> compares 11 states across three renderers. It sends a late event to a removed row and verifies that the restored folder stays open. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/App.test.tsx">mailbox tests</a> check the reader and command target. The <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/table.test.tsx">list tests</a> cover changes to selection and stale actions.</p>
      <p className="references"><a href="https://github.com/851-labs/foreign-views/blob/main/packages/core/tests/navigation.test.tsx">Renderer parity</a> · <a href="https://github.com/851-labs/foreign-views/blob/main/packages/native/Tests/ForeignViewsNativeTests/WindowNavigationTests.swift">Native focus and menu tests</a> · <GuideLink id="inspector">Inspect your own window</GuideLink></p>
    </article>
  );
}
