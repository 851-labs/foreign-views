import { LibraryExamples, LibrarySteps } from "../components/Library";
import { GuideLink } from "../components/GuideLink";

export function Walkthrough() {
  return <>
    <h2 id="walkthrough">Try the sidebar</h2>
    <p>Step through the Library window on macOS. Watch what happens to Fiction when a filter removes its parent and then restores it.</p>
    <LibrarySteps />
    <p>Follow the <GuideLink id="keep-folders-open">Mail walkthrough</GuideLink> to store disclosure state by folder and open a context menu on a different row.</p>
    <h2 id="library-source">Run Library</h2>
    <p>Choose the version that matches your project. All three examples build the same AppKit sidebar.</p>
    <LibraryExamples name="Sidebar" section="library-source" />
  </>;
}
