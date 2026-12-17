(() => {
  const $ = id => document.getElementById(id)
  const eq = (actual, expected, key) => {
    if (actual !== expected) throw Error(key + " expected " + expected + ", got " + actual)
  }
  const search = term => {
    $("search").value = term
    $("search").dispatchEvent(new Event("input"))
  }
  const dump = JSON.parse($("data").textContent)
  const primary = dump.controls ? "NSSlider" : "Toggle"
  const alternate = dump.controls ? "NSButton" : "Stepper"
  eq($("name").textContent, primary, "default")
  eq($("compact").hidden, innerWidth > 685, "compact layout")
  $("compact").value = alternate
  $("compact").dispatchEvent(new Event("change"))
  eq($("name").textContent, alternate, "compact selector")
  eq($("list").children.length, dump.types, "all")
  $("choices").children[1].click()
  eq($("list").children.length, dump.supported, "checked")
  $("choices").children[2].click()
  eq($("list").children.length, dump.types - dump.supported, "other")
  eq($("available").hidden, true, "missing declaration")
  eq($("missing").hidden, false, "wrapper guidance")
  $("choices").children[0].click()
  search("not-a-match")
  eq($("list").children.length, 0, "no match")
  if (dump.controls) {
    const field = key => Array.from($("options").querySelectorAll("input")).find(box => box.value === key)
    const change = (key, value, event = "change") => {
      $(key).value = value
      $(key).dispatchEvent(new Event(event))
    }
    const output = () => $("output").textContent
    search("minValue")
    eq(Array.from($("list").children).some(b => b.dataset.name === primary),true,"by setter")
    search("NsSlIdEr")
    eq($("name").textContent,primary,"case insensitive")
    eq($("command").textContent, "bun run appkit NSSlider --props minValue,maxValue,isContinuous --bind doubleValue --emit","default command")
    change("find","continuous","input")
    eq($("options").querySelectorAll("input").length,1,"filter setters")
    change("find","","input")
    field("integerValue").click()
    eq($("export").hidden,true,"conflicting values")
    eq(output(),"","invalid selection clears previous snippet")
    field("integerValue").click()
    const up = () => $("order").lastElementChild.children[1].click()
    up()
    eq($("command").textContent,"bun run appkit NSSlider --props minValue,maxValue,doubleValue,isContinuous --bind doubleValue --emit","ordered binding")
    $("order").children[2].children[1].click()
    eq($("error").textContent.includes("range"),true,"invalid ordering")
    $("order").children[1].children[2].click()
    $("order").children[2].children[3].click()
    eq($("action").value,"","removed binding")
    change("action",":press")
    eq(JSON.parse(output()).views[0].control.action,"onPress","press")
    search("NSSwitch")
    search("")
    eq($("action").value,":press","per-control editing")
    $("reset").click()

    const cases = [], presets = {}
    const capture = () => {
      eq($("export").hidden,false,$("name").textContent + " · " + $("error").textContent)
      const manifest = JSON.parse(output()), command = $("command").textContent
      const sample = {manifest,command}
      for (const key of ["ts","react","solid","json"]) {
        $("tabs").querySelector('[data-tab="' + key + '"]').click()
        if (key !== "json") sample[key] = output()
      }
      return sample
    }
    for (const [n,control] of dump.controls.entries()) {
      if (!control.fields.length) continue
      $("list").children[n].click()
      if ($("order").children.length) presets[control.name] = capture()
      $("clear").click()
      for (const f of control.fields) {
        const box = field(f.name)
        box.click()
        cases.push(capture())
        eq(document.documentElement.scrollWidth <= innerWidth,true,"width for " + control.name + "." + f.name)
        box.click()
      }
      $("reset").click()
    }
    eq(cases.length,dump.setters,"checked all setters")
    search("")
    window.scrollTo(0,0)
    return JSON.stringify({checked:cases.length, cases, presets})
  }
  search("isOn")
  eq(Array.from($("list").children).some(b => b.dataset.name === "Toggle"),true,"by field")
  search("tOgGle")
  eq($("name").textContent, "Toggle", "case insensitive")
  for (const [index,key] of ["ts","react","solid"].entries()) {
    $("tabs").children[index].click()
    eq($("output").textContent,dump.samples[$("forms").value][key],"example " + key)
  }
  $("tabs").children[3].click()
  search("")
  let checked = 0
  for (const [n,view] of dump.views.entries()) {
    if (!view.forms.length) continue
    $("list").children[n].click()
    for (const form of view.forms) {
      $("forms").value = form.id
      $("forms").dispatchEvent(new Event("change"))
      const emitted = JSON.parse($("output").textContent)
      eq(JSON.stringify(emitted.views),JSON.stringify([form.declaration]),view.name)
      eq($("command").textContent.includes(form.id),true,"command")
      eq($("swift").textContent,dump.samples[form.id].call,"Swift expression")
      ++checked
    }
    eq(document.documentElement.scrollWidth <= innerWidth,true,"viewport width for " + view.name)
  }
  eq(checked,dump.calls,"total")
  $("tabs").children[0].click()
  search("")
  window.scrollTo(0,0)
  return JSON.stringify({checked})
})()
