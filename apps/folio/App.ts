import { batch, createHotState, NSSearchField, onHotDispose, type MenuBar, type WindowOptions } from "@foreign-views/appkit";
import { Action, Button, Divider, HStack, Image, ScrollView, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui";
import { FolioIndex, ReaderView, requiredNative } from "./foreign-views.generated";
import { empty, Library } from "./model";

export const windowOptions: WindowOptions = {
  title: "Folio", width: 1144, height: 750, minWidth: 902, minHeight: 596,
  appearance: "light", background: 0xe7eaeb, host: "swiftui", trafficLights: "inset",
  requires: requiredNative,
};

const ink = 0x192e39;
const secondary = 0x586973;
const accent = 0xad4225;
const surface = 0xf7f8f9;

function icon(symbol: string, label: string, onPress: () => void) {
  return new Button({ icon: symbol, label, onPress, variant: "plain", color: ink,
    symbolSize: 15, width: 30, height: 30 });
}

function thumbnail(index: number, name: string, open: () => void) {
  const preview = new HStack([new Symbol({icon:"doc", color:0x849098, accessibilityHidden:true})],
    { width:74, height:54, radius:5, background:0xe7ebee });
  const title = new Text(name, {size:14, weight:"semibold", color:ink, singleLine:true});
  const detail = new Text("", {size:12, digits:true, color:secondary, singleLine:true});
  const flag = new Symbol({icon:"bookmark.fill", color:accent, symbolSize:12, hidden:true});
  const button = new Action([preview, new VStack([title, detail],
    {align:"leading", spacing:4}), new Spacer(), flag],
    { label:name, height:74, spacing:11, fill:true, insetX:10, radius:11, onPress:open });
  let last: string | undefined;
  return { button, show(library: Library) {
    const selected = library.state.page === index, saved = library.state.bookmarks.includes(index);
    button.set({ selected, background:selected ? 0xdce6ed : undefined,
      label: (saved ? "Bookmarked, " : "") + name });
    flag.set({hidden:!saved});
    const hit = library.results?.find(match => match.index === index);
    const matches = hit ? " · " + hit.occurrences + (hit.occurrences === 1 ? " match" : " matches") : "";
    detail.setText((library.book?.sample ? "Page " + (index+1) : "of " + library.total) + matches);
    const image = library.previews.get(index);
    if (image && last !== image) {
      last = image;
      preview.setChildren([new Image({ source:image, width:74, height:54, fit:"fit", accessibilityHidden:true })]);
    }
  }};
}

export default function App() {
  const hot = createHotState("folio", empty());
  const library = new Library(hot.value, FolioIndex, () => batch(draw));
  const state = library.state;
  const rows = new Map<number, ReturnType<typeof thumbnail>>();
  const reader = new ReaderView({
    layout: { fill:true, grow:true },
    onBook(book) {
      rows.clear();
      const page = !library.book && book.sample ? state.page : 0;
      library.load(book);
      // Snapshot only the built-in guide. Rebuilding an app must never apply
      // an imported document's search or bookmarks to a different PDF.
      hot.value = book.sample ? state : empty();
      search.replace(state.query);
      if (page) show(page);
    },
    onPosition: value => library.move(value),
    onError: message => { library.status = message; draw(); },
    onSave: () => { library.status = "Copy saved"; draw(); },
  });
  onHotDispose(() => library.dispose());

  function show(index: number) {
    if (!library.book || index < 0 || index >= library.total) return;
    reader.command("show", {book:library.book.id, index});
  }
  const open = () => reader.command("open");
  const save = () => reader.command("saveCopy");
  const sample = () => reader.command("sample");
  const back = () => show(state.page - 1);
  const next = () => show(state.page + 1);
  const toggle = () => library.bookmark();
  const fit = () => reader.command("fit");
  const zoomIn = () => reader.command("zoomIn");
  const zoomOut = () => reader.command("zoomOut");
  const search = new NSSearchField({
    placeholder: "Search document", value: state.query, layout: {accessible:"Search document", fill:true},
    onChange(text) { search.set({value:text}); library.find(text); },
    onSubmit(text) { library.submit(text, show); },
  });

  const previous = icon("chevron.left", "Previous page", back);
  const forward = icon("chevron.right", "Next page", next);
  const pageNumber = new Text("", {size:13, digits:true, weight:"medium", color:ink, minWidth:54});
  const title = new Text("Folio", {size:14, weight:"semibold", color:ink, singleLine:true});
  const bookmark = icon("bookmark", "Bookmark page", toggle);
  const scale = new Button({label:"Fit", onPress:fit, help:"Fit page", variant:"plain", width:52, height:30, color:ink});
  const toolbar = new HStack([
    new Symbol({icon:"doc.richtext", color:secondary, symbolSize:16, accessibilityHidden:true}), title, new Spacer(),
    new HStack([previous, pageNumber, forward], {spacing:2, glass:"capsule", insetX:3}),
    new Spacer(),
    new HStack([icon("minus.magnifyingglass", "Zoom out", zoomOut), scale,
      icon("plus.magnifyingglass", "Zoom in", zoomIn)], {spacing:0, glass:"capsule", insetX:3}),
    bookmark, icon("square.and.arrow.down", "Save a copy", save),
  ], { fill:true, height:56, spacing:8, leading:20, trailing:14, background:surface });

  const filter = icon("bookmark", "Show bookmarks", () => library.toggleFilter());
  const pages = new Text("Pages", {size:15, weight:"bold", color:ink, singleLine:true});
  const list = new ScrollView([], {align:"leading", spacing:2, lazy:false, grow:true, fill:true, indicator:false});
  const notice = new Text("", {size:13, color:secondary, lineLimit:3, top:12, insetX:9});
  const prevGroup = icon("chevron.up", "Previous six", () => library.flipGroup(-1));
  const nextGroup = icon("chevron.down", "Next six", () => library.flipGroup(1));
  const range = new Text("", {size:12, color:secondary, digits:true});
  const pagination = new HStack([prevGroup, new Spacer(), range, new Spacer(), nextGroup], {fill:true, insetX:5});
  const restore = new Button({label:"Guide", variant:"borderless", help:"Return to Drift", onPress:sample});
  const sidebar = new VStack([
    new HStack([new Symbol({icon:"book.closed.fill", color:accent, symbolSize:16, accessibilityHidden:true}),
      new Text("Folio", {size:17, weight:"bold", color:ink}), new Spacer()],
      {leading:83, height:56, fill:true, spacing:7}),
    new HStack([search], {insetX:8, bottom:11, top:4, fill:true}),
    new HStack([pages, new Spacer(), filter], {fill:true, leading:10, trailing:4, bottom:6}),
    list, pagination,
    new HStack([
      new Button({label:"Open PDF…", onPress:open, large:true}),
      new Spacer(), restore,
    ], {spacing:6, insetX:9, top:12, bottom:17, fill:true}),
  ], {width:246, grow:true, spacing:0, insetX:10, background:surface});
  const status = new Text("", {size:12, color:secondary, singleLine:true});
  const size = new Text("", {size:12, color:secondary, digits:true});
  const footer = new HStack([status, new Spacer(), size], {height:35, fill:true, insetX:20});
  const body = new VStack([toolbar, reader, footer], {fill:true, grow:true, spacing:0});
  const root = new HStack([sidebar, new Divider({vertical:true, color:0xd6dce0}), body],
    {fill:true, grow:true, spacing:0, background:0xe7eaeb});

  function menus(): MenuBar {
    return [
      {title:"File", items:[
        {id:"open", title:"Open PDF…", shortcut:"o", onPress:open},
        {id:"guide", title:"Return to Drift", disabled:library.book?.sample, onPress:sample},
        "separator",
        {id:"save", title:"Save a Copy…", shortcut:"shift+s", disabled:!library.book, onPress:save},
      ]},
      {title:"View", items:[
        {id:"find", title:"Find in Document", shortcut:"f", onPress:() => search.focus()},
        {id:"focus", title:"Focus Document", shortcut:"l", onPress:() => reader.command("focus")},
        "separator",
        {id:"back", title:"Previous Page", shortcut:"[", disabled:state.page <= 0, onPress:back},
        {id:"next", title:"Next Page", shortcut:"]", disabled:state.page+1 >= library.total, onPress:next},
        {id:"mark", title:library.marked ? "Remove Bookmark" : "Bookmark Page", shortcut:"d", onPress:toggle},
        "separator",
        {id:"in", title:"Zoom In", shortcut:"=", onPress:zoomIn},
        {id:"out", title:"Zoom Out", shortcut:"-", onPress:zoomOut},
        {id:"fit", title:"Fit Page", shortcut:"0", onPress:fit},
      ]},
    ];
  }

  function draw() {
    const available = library.filtered.length;
    const visible = library.visible;
    const book = library.book, position = library.position;
    title.setText(book?.title ?? "Folio");
    pages.setText(library.query ? "Search results" : state.onlySaved ? "Bookmarks" : "Pages");
    pageNumber.setText(book ? (state.page+1) + " of " + library.total : "–");
    previous.set({disabled:!book || state.page === 0, opacity:state.page > 0 ? 1 : 0.35});
    forward.set({disabled:!book || state.page+1 >= library.total, opacity:state.page+1 < library.total ? 1 : 0.35});
    scale.set({label: position && !position.fit ? position.scale + "%" : "Fit"});
    bookmark.set({ icon:library.marked ? "bookmark.fill" : "bookmark", color:library.marked ? accent : ink,
      label:library.marked ? "Remove bookmark" : "Bookmark page", disabled:!book });
    filter.set({icon:state.onlySaved ? "bookmark.fill" : "bookmark", color:state.onlySaved ? accent : secondary,
      label:state.onlySaved ? "Show all pages" : "Show bookmarks"});
    restore.set({hidden:book?.sample !== false});
    status.setText(library.status || (library.finding ? "Searching…" : book ? book.titles[state.page] : "Preparing the guide…"));
    size.setText(position ? (position.fit ? "Fit page   ·   " : "") + position.scale + "%" : "");
    pagination.set({hidden:available <= 6});
    range.setText((library.offset+1) + "–" + (library.offset+visible.length) + " of " + available);
    prevGroup.set({disabled:!library.previousGroup, opacity:library.previousGroup ? 1 : 0.3});
    nextGroup.set({disabled:!library.nextGroup, opacity:library.nextGroup ? 1 : 0.3});
    for (const id of rows.keys()) if (!visible.includes(id)) rows.delete(id);
    if (!visible.length || !book) {
      notice.setText(!book ? "Loading…" : library.finding ? "Searching…" :
        state.onlySaved ? "No bookmarked pages" : "No matching pages");
      list.setChildren([notice]);
    } else {
      list.setChildren(visible.map(i => {
        if (!rows.has(i)) rows.set(i, thumbnail(i, book.titles[i], () => show(i)));
        const row = rows.get(i)!;
        row.show(library);
        return row.button;
      }));
    }
    reader.set({highlight:!library.finding && library.results?.length ? library.query : ""});
    root.set({menuBar:menus()});
    library.loadVisiblePreviews();
  }
  draw();
  return root;
}
