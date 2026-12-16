// All guides and snippets live in the HTML. This page also works from file://.
(() => {
  "use strict";
  const $ = (query, root = document) => root.querySelector(query);
  const all = (query, root = document) => Array.from(root.querySelectorAll(query));
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const icon = name => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  };
  const setCurrent = (links, active, value) => {
    if (active?.getAttribute("aria-current") === value) return;
    for (const link of links) {
      if (link === active) link.setAttribute("aria-current", value);
      else link.removeAttribute("aria-current");
    }
    // Keep the current topic visible in a short desktop window.
    const nav = active?.parentElement;
    if (nav?.clientHeight && nav.scrollHeight > nav.clientHeight) {
      const top = active.offsetTop, bottom = top + active.offsetHeight;
      if (top < nav.scrollTop) nav.scrollTop = top;
      else if (bottom > nav.scrollTop + nav.clientHeight) nav.scrollTop = bottom - nav.clientHeight;
    }
  };

  const theme = $(".theme");
  function applyTheme(light) {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    theme.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
    theme.replaceChildren(icon(light ? "moon" : "sun"));
  }
  try { applyTheme(localStorage.getItem("foreign-views-theme") === "light"); } catch {}
  theme.hidden = false;
  theme.onclick = () => {
    applyTheme(document.documentElement.dataset.theme !== "light");
    try { localStorage.setItem("foreign-views-theme", document.documentElement.dataset.theme); } catch {}
  };

  // Index plain text before adding controls and syntax colors.
  const topics = all("#topics a");
  const pages = topics.map(a => document.getElementById(a.hash.slice(1)));
  const sections = [];
  for (const [i, page] of pages.entries()) {
    const topic = topics[i].textContent;
    for (const node of page.children) {
      if (node === page.firstElementChild || node.matches("h2")) {
        const root = node === page.firstElementChild;
        sections.push({
          id: root ? page.id : node.id, title: root ? topic : node.textContent,
          category: root ? "" : topic, content: "", terms: [],
        });
      } else {
        const section = sections.at(-1);
        section.content += " " + node.textContent.toLowerCase();
        if (!node.matches("pre")) {
          for (const term of all("code, dt", node)) section.terms.push(term.textContent.toLowerCase());
        }
      }
    }
  }

  function highlight(code, source) {
    const tokens = /"[^"\n]*"|\b(?:import|export|function|default|const|from|return|type|if|new|let|async|await|class|struct|var|some)\b|\b(?:0x[\da-f]+|\d[\d_]*(?:\.\d+)?)\b|\b[A-Z][a-zA-Z]*\b/g;
    let offset = 0;
    code.replaceChildren();
    for (const match of source.matchAll(tokens)) {
      const word = match[0];
      const kind = word.startsWith('"') ? "string" : /^\d/.test(word) ? "number" :
        /^[A-Z]/.test(word) ? "tag" : "keyword";
      code.append(source.slice(offset, match.index), el("span", word, kind));
      offset = match.index + word.length;
    }
    code.append(source.slice(offset));
  }

  async function copyText(source, code) {
    try {
      await navigator.clipboard.writeText(source);
      return true;
    } catch {
      // Some local previews and embedded browsers disallow the Clipboard API.
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      try { if (!document.execCommand?.("copy")) return false; }
      catch { return false; }
      selection.removeAllRanges();
      return true;
    }
  }

  for (const pre of all("pre")) {
    const code = $("code", pre);
    const source = code.textContent;
    const file = pre.dataset.file;
    const snippet = el("div", "", file ? "snippet" : "snippet shell");
    pre.replaceWith(snippet);
    if (file) {
      const bar = el("div", "", "filename");
      bar.append(icon("code"), file);
      snippet.append(bar);
      highlight(code, source);
    } else if (source.includes("\n")) pre.classList.add("multiline");
    const copy = el("button", "", "copy icon-button");
    copy.setAttribute("aria-label", "Copy " + (file || "command"));
    copy.title = copy.getAttribute("aria-label");
    copy.append(icon("copy"));
    const feedback = el("span", "", "feedback-text");
    feedback.setAttribute("role", "status");
    let timer;
    copy.onclick = async () => {
      const copied = await copyText(source, code);
      clearTimeout(timer);
      copy.classList.add("feedback");
      copy.replaceChildren(icon(copied ? "check" : "copy"), feedback);
      feedback.textContent = copied ? "Copied" : "Text selected";
      timer = setTimeout(() => {
        copy.classList.remove("feedback");
        copy.replaceChildren(icon("copy"));
        feedback.textContent = "";
      }, 1700);
    };
    snippet.append(pre, copy);
  }

  // Keep the counter and draft examples on the same renderer.
  // Without JavaScript the variants are ordinary, consecutive examples.
  const choices = all(".choice button");
  function chooseRenderer(renderer) {
    for (const button of choices) {
      const selected = button.dataset.renderer === renderer;
      button.setAttribute("aria-pressed", String(selected));
      document.getElementById(button.getAttribute("aria-controls")).hidden = !selected;
    }
  }
  for (const button of choices) button.onclick = () => {
    chooseRenderer(button.dataset.renderer);
    const id = button.getAttribute("aria-controls");
    // Retain the selected code example when sharing the link or reloading.
    try { history.replaceState(null, "", "#" + id); } catch {}
  };
  for (const choice of all(".choice")) choice.hidden = false;
  chooseRenderer("appkit");

  const menu = $(".menu"), shade = $(".scrim"), mobile = matchMedia("(max-width: 900px)");
  const menuOpen = () => document.body.classList.contains("nav-open");
  function setMenu(open) {
    document.body.classList.toggle("nav-open", open);
    shade.hidden = !open;
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    menu.replaceChildren(icon(open ? "close" : "menu"));
    $("main").inert = open;
    if (open) $("#topics a[aria-current]")?.focus();
  }
  menu.hidden = false;
  menu.onclick = () => setMenu(!menuOpen());
  shade.onclick = () => { setMenu(false); menu.focus(); };
  mobile.addEventListener("change", () => setMenu(false));

  const outline = $(".outline"), pager = $(".pager");
  let activePage, headings = [], markers = [];
  function followScroll() {
    if (!headings.length || outline.offsetWidth === 0) return;
    let index = headings.findLastIndex(h => h.getBoundingClientRect().top <= 128);
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) index = headings.length - 1;
    setCurrent(markers, markers[Math.max(0, index)], "location");
  }
  function updateNavigation(page) {
    const index = pages.indexOf(page);
    activePage = page;
    for (const item of pages) item.hidden = item !== page;
    setCurrent(topics, topics[index], "page");
    document.title = topics[index].textContent + " · Foreign Views Docs";
    headings = all("h2", page);
    markers = headings.map(h => {
      const link = el("a", h.textContent);
      link.href = "#" + h.id;
      return link;
    });
    outline.hidden = markers.length === 0;
    outline.replaceChildren(el("h2", "On this page"), ...markers);
    pager.hidden = false;
    pager.replaceChildren();
    for (const [i, label] of [[index - 1, "Previous"], [index + 1, "Next"]]) {
      if (!topics[i]) continue;
      const a = el("a", "", label.toLowerCase());
      a.href = topics[i].hash;
      a.append(el("small", label), topics[i].textContent);
      pager.append(a);
    }
  }
  function navigate(first = false) {
    setMenu(false);
    const target = document.getElementById(location.hash.slice(1));
    const page = target?.closest("article") || pages[0];
    const variant = target?.matches(".variants > [id]") && $('.choice [aria-controls="' + target.id + '"]');
    if (variant) chooseRenderer(variant.dataset.renderer);
    const destination = variant ? document.getElementById(target.parentElement.dataset.section)
      : target?.matches("article h2") ? target : page;
    if (activePage !== page) updateNavigation(page);
    if (destination === page) window.scrollTo(0, 0);
    else destination.scrollIntoView({block: "start"});
    if (!first) {
      destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
    }
    followScroll();
  }
  $(".skip").onclick = event => {
    event.preventDefault();
    setMenu(false);
    $("main").focus();
    window.scrollTo(0, 0);
  };
  window.addEventListener("hashchange", () => navigate());
  window.addEventListener("scroll", followScroll, { passive: true });
  window.addEventListener("resize", followScroll);
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (link && link.hash === location.hash) {
      event.preventDefault();
      navigate();
    }
  });

  // Reuse a single viewer for all of the native window screenshots.
  const preview = $(".preview"), picture = $(".preview-picture"), zoom = $(".zoom", preview);
  function actualSize(show) {
    picture.classList.toggle("actual-size", show);
    zoom.textContent = show ? "Fit to window" : "Actual size";
  }
  for (const figure of all("figure[data-app]")) {
    const source = $("img", figure);
    const button = el("button");
    button.setAttribute("aria-label", "Enlarge " + figure.dataset.app + " screenshot");
    button.setAttribute("aria-haspopup", "dialog");
    source.replaceWith(button);
    button.append(source);
    button.onclick = () => {
      const image = new Image();
      image.alt = source.alt;
      image.src = source.src;
      picture.replaceChildren(image);
      $("#preview-title").textContent = figure.dataset.app;
      actualSize(false);
      button.focus({preventScroll: true});
      preview.showModal();
    };
  }
  zoom.onclick = () => actualSize(!picture.classList.contains("actual-size"));
  $(".close", preview).onclick = () => preview.close();
  preview.onclick = event => { if (event.target === preview) preview.close(); };
  preview.onclose = () => picture.replaceChildren();

  const dialog = $("dialog:not(.preview)"), open = $(".search-open"), input = $("input", dialog), list = $(".results");
  let matches = [], cursor = 0;
  function selectResult(i) {
    if (!matches.length) return;
    cursor = (i + matches.length) % matches.length;
    for (const link of matches) link.setAttribute("aria-selected", String(link === matches[cursor]));
    matches[cursor].scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", matches[cursor].id);
  }
  function search() {
    const query = input.value.toLowerCase().trim();
    const words = query.split(/\s+/);
    function score(section) {
      if (!query) return section.category ? 0 : 1;
      const name = section.title.toLowerCase();
      if (query === name) return section.category ? 11 : 12;
      if (name.includes(query)) return 9;
      const exact = section.terms.filter(term => term === query).length;
      if (exact) return 8 + exact / (exact + 1);
      if (section.terms.some(term => term.startsWith(query))) return 6;
      if (words.every(w => (name + " " + section.category.toLowerCase() + section.content).includes(w))) {
        return section.content.includes(query) ? 4 : 2;
      }
      return 0;
    }
    const found = sections.map(section => ({section, score: score(section)}))
      .filter(item => item.score).sort((a, b) => b.score - a.score);
    matches = found.map(({section}, i) => {
      const link = el("a", section.title);
      link.href = "#" + section.id;
      link.id = "match-" + i;
      link.setAttribute("role", "option");
      link.tabIndex = -1;
      if (section.category) link.append(el("span", section.category));
      link.onpointermove = () => { if (i !== cursor) selectResult(i); };
      link.onclick = () => dialog.close();
      return link;
    });
    list.replaceChildren(...matches);
    list.hidden = !matches.length;
    $(".empty", dialog).hidden = !!matches.length;
    input.setAttribute("aria-expanded", String(!!matches.length));
    if (matches.length) selectResult(0);
    else input.removeAttribute("aria-activedescendant");
  }
  open.hidden = false;
  open.onclick = () => {
    setMenu(false);
    input.value = "";
    dialog.showModal();
    input.focus();
    search();
  };
  input.oninput = search;
  input.onkeydown = event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      selectResult(cursor + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      matches[cursor]?.click();
    }
  };
  $("button", dialog).onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const {left, right, top, bottom} = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menuOpen()) shade.click();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (preview.open) preview.close();
      if (dialog.open) dialog.close();
      else open.click();
    }
  });
  document.documentElement.classList.add("enhanced");
  navigate(true);
})();
