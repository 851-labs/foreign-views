import { GuideLink } from "../components/GuideLink";
import { Screenshot } from "../components/Screenshot";
import { Snippet } from "../components/Snippet";
import { menu } from "../generated/library.json";

export default function QuickStart() {
  return (
    <article id="quickstart">
      <h1>Quick start</h1>
      <p>Foreign Views lets you build native macOS apps in TypeScript. Run the Mail example, then edit a native context menu in React while the window stays open.</p>

      <h2 id="open-mail">Run Mail</h2>
      <p>You’ll need macOS 26 or later, Xcode with Swift 6.2 or newer, and <a href="https://bun.sh/">Bun</a>. Run these commands in Terminal.</p>
      <Snippet>{`git clone https://github.com/851-labs/foreign-views.git
cd foreign-views
bun install --frozen-lockfile --ignore-scripts
bun run dev mail`}</Snippet>
      <p>The first run compiles the Swift host. Mail opens with local sample messages. Select the first message, then right-click <strong>All Inboxes</strong> in the sidebar. Look for <strong>Open Mailbox</strong> and press <kbd>Esc</kbd> to dismiss the menu.</p>

      <h2 id="edit-mail-menu">Edit a native menu</h2>
      <p>Open <a href={menu.href}>apps/mail/Mailboxes.tsx</a>. Each <GuideLink id="api-components-sidebar-item"><code>SidebarItem</code></GuideLink> contains a <GuideLink id="api-components-menu"><code>Menu</code></GuideLink>. AppKit displays its actions when you right-click the row.</p>
      <Snippet file="Mailboxes.tsx · inside SidebarItem">{menu.code}</Snippet>
      <p>Change <code>Open Mailbox</code> to <code>Open Folder</code> and save. Right-click <strong>All Inboxes</strong> again. The new label appears and the message you selected stays open. <GuideLink id="refresh">Fast Refresh</GuideLink> applies the edit to the running app.</p>

      <h2 id="mail-window">Explore the window</h2>
      <p>Click <strong>Downloading Messages</strong> in the sidebar to finish the simulated sync. Open <strong>View Options</strong> (•••) above the message list and choose <strong>Use AppKit List</strong>. The message stays open as the app switches to a native table.</p>
      <Screenshot name="Mail" file="mail-appkit-window.jpg" width={1800} height={1129}
        alt="Mail with the AppKit message list, a selected message, the mailbox sidebar and the native toolbar." />
      <p>Follow the <GuideLink id="mail-navigation">window layout</GuideLink> from <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/App.tsx">App.tsx</a> into the <GuideLink id="api-components-toolbar">toolbar</GuideLink>, <GuideLink id="api-components-sidebar">sidebar</GuideLink> and <GuideLink id="mail-appkit">AppKit list</GuideLink>. Press <kbd>Control</kbd> <kbd>C</kbd> in Terminal to stop the app.</p>

      <h2 id="test-mail-menu">Test the change</h2>
      <p>The Mail tests find menu items by their visible labels. In <a href="https://github.com/851-labs/foreign-views/blob/main/apps/mail/tests/App.test.tsx#L74-L112">apps/mail/tests/App.test.tsx</a>, change both occurrences of <code>Open Mailbox</code> to <code>Open Folder</code>. Run the tests from the repository root.</p>
      <Snippet>bun test ./apps/mail/tests</Snippet>
      <p>The tests open a mailbox from its menu and check which folder is selected, all without opening a window. To undo the exercise, restore the original label in both files.</p>

      <h2 id="choose-start">Build your own app</h2>
      <ul>
        <li><GuideLink id="new-project">Create a project</GuideLink> with AppKit, React or Solid.</li>
        <li><GuideLink id="counter-guide">Compare the three renderers</GuideLink> with the same counter.</li>
        <li><GuideLink id="testing">Test a view without a window</GuideLink> or <GuideLink id="apps">browse the example apps</GuideLink>.</li>
      </ul>
    </article>
  );
}
