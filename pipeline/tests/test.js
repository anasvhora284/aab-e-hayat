"use strict";

const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const SITE = "/storage/emulated/0/Download/Aab_e_Hayat_Web";
const INDEX = path.join(SITE, "index.html");
const DATA_JS = path.join(SITE, "data.js");
const APP_JS = path.join(SITE, "app.js");
const ARTIFACTS = ["#CHAPTER", "AAB - E - HAYAT", "To Be Continue", "\u25A0", "\u2728", "\u270D"];

const results = [];
let passed = 0;
let failed = 0;

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  if (ok) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${detail ? `\n      ${String(detail).replace(/\n/g, "\n      ")}` : ""}`);
  }
}

async function test(name, fn) {
  try {
    const detail = await fn();
    record(name, true, detail);
  } catch (err) {
    record(name, false, err && err.message ? err.message : String(err));
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label || "value"}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function makeLocalStorage() {
  const store = new Map();
  return {
    getItem(key) {
      key = String(key);
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    get length() {
      return store.size;
    }
  };
}

function pageInfo(pages) {
  const empty = [];
  for (let i = 0; i < pages.length; i++) {
    if (typeof pages[i] !== "string" || pages[i].trim() === "") empty.push(i);
  }
  return empty;
}

(async () => {
  console.log("Aab-e-Hayat jsdom harness");
  console.log(`Site: ${SITE}`);
  console.log("");

  const consoleErrors = [];
  const jsdomErrors = [];
  const windowErrors = [];
  const unhandledRejections = [];

  const virtualConsole = new VirtualConsole();
  virtualConsole.on("error", (...args) => {
    consoleErrors.push(args.map(String).join(" "));
  });
  virtualConsole.on("jsdomError", (err) => {
    jsdomErrors.push(err && err.message ? err.message : String(err));
  });

  let dom;
  try {
    dom = await JSDOM.fromFile(INDEX, {
      runScripts: "dangerously",
      resources: "usable",
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(window) {
        Object.defineProperty(window, "localStorage", {
          value: makeLocalStorage(),
          configurable: true
        });
        window.addEventListener("error", (event) => {
          windowErrors.push(event.error ? String(event.error.stack || event.error) : String(event.message));
        });
        window.addEventListener("unhandledrejection", (event) => {
          unhandledRejections.push(String(event.reason && (event.reason.stack || event.reason)));
        });
      }
    });
  } catch (err) {
    console.error("FATAL: could not construct jsdom:", err);
    process.exit(1);
  }

  const { window } = dom;
  const { document } = window;

  if (document.readyState !== "complete") {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("window load event timed out after 60s")), 60000);
      window.addEventListener("load", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  const data = window.BOOK_DATA;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const pageText = () => {
    const el = $(".page-num");
    return el ? el.textContent.trim() : "";
  };
  const pageNumber = () => {
    const m = pageText().match(/^Page (\d+) of (\d+)$/);
    return m ? { page: Number(m[1]), total: Number(m[2]) } : null;
  };
  const kickerText = () => {
    const el = $(".kicker");
    return el ? el.textContent.trim() : "";
  };
  const click = (sel) => {
    const el = $(sel);
    if (!el) throw new Error(`missing element ${sel}`);
    el.click();
  };
  const openChapter = (index) => {
    const btn = document.querySelector(`.chapter-item[data-i="${index}"]`);
    if (!btn) throw new Error(`missing sidebar button for chapter index ${index}`);
    btn.click();
  };
  const setSearch = (value) => {
    const input = $("#search");
    input.value = value;
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  const key = (k) => {
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true }));
  };

  await test("index.html + data.js + app.js load under jsdom", () => {
    assert(document.readyState === "complete", `document.readyState is ${document.readyState}`);
    assert(Array.isArray(data), "window.BOOK_DATA is not an array");
    assert($(".hero"), "hero view did not render");
  });

  await test("BOOK_DATA contains exactly 145 chapters", () => {
    assert(Array.isArray(data), "BOOK_DATA missing");
    assertEqual(data.length, 145, "chapter count");
  });

  await test("all chapters have at least one page", () => {
    const bad = data.filter((c) => !Array.isArray(c.pages) || c.pages.length < 1).map((c) => c.id);
    assert(bad.length === 0, `chapters with no pages: ${bad.slice(0, 20).join(", ")}`);
  });

  await test("no chapter page HTML is empty", () => {
    const bad = [];
    for (const c of data) {
      for (const i of pageInfo(c.pages)) bad.push(`chapter ${c.id} page ${i + 1}`);
    }
    assert(bad.length === 0, `empty pages (${bad.length}): ${bad.slice(0, 20).join("; ")}`);
  });

  await test("chapter IDs are sequential 1..145", () => {
    const bad = [];
    data.forEach((c, i) => {
      if (c.id !== i + 1) bad.push(`index ${i}: id ${c.id}`);
    });
    assert(bad.length === 0, bad.slice(0, 10).join("; "));
  });

  await test("first chapter boundary (id 1, title, pages)", () => {
    assertEqual(data[0].id, 1, "first chapter id");
    assert(/^Chapter\s+1\b/i.test(data[0].title), `unexpected first title: ${data[0].title}`);
    assert(data[0].pages.length >= 1, "first chapter has no pages");
  });

  await test("last chapter boundary (id 145, title, pages)", () => {
    const last = data[data.length - 1];
    assertEqual(last.id, 145, "last chapter id");
    assert(/^Chapter\s+145\b/i.test(last.title), `unexpected last title: ${last.title}`);
    assert(last.pages.length >= 1, "last chapter has no pages");
  });

  await test("sidebar renders 145 chapter buttons", () => {
    assertEqual($$(".chapter-item").length, 145, "sidebar chapter button count");
  });

  await test("clicking a chapter opens the reader", () => {
    openChapter(0);
    assert($(".reader-head"), "reader header not rendered");
    assertEqual(kickerText(), "Chapter 1 of 145", "reader kicker");
    assertEqual(pageNumber()?.page, 1, "reader start page");
  });

  await test("first chapter boundary disables previous controls", () => {
    openChapter(0);
    assert($("#prevPage").disabled, "prevPage should be disabled on chapter 1 page 1");
    assert($("#prevCh").disabled, "prevCh should be disabled on chapter 1");
  });

  await test("last chapter boundary disables next chapter control", () => {
    openChapter(144);
    assertEqual(kickerText(), "Chapter 145 of 145", "last chapter kicker");
    assert($("#nextCh").disabled, "nextCh should be disabled on chapter 145");
  });

  await test("next page button advances page and indicator", () => {
    openChapter(0);
    const before = pageNumber();
    assert(before, "page indicator not found");
    click("#nextPage");
    const after = pageNumber();
    assertEqual(after.page, before.page + 1, "page number after Next");
    assertEqual(after.total, before.total, "page total after Next");
  });

  await test("previous page button returns to prior page and indicator", () => {
    const before = pageNumber();
    click("#prevPage");
    const after = pageNumber();
    assertEqual(after.page, before.page - 1, "page number after Previous");
  });

  await test("next chapter button navigates to next chapter", () => {
    openChapter(0);
    const firstTotal = data[0].pages.length;
    assertEqual(pageNumber().total, firstTotal, "chapter 1 page total");
    click("#nextCh");
    assertEqual(kickerText(), "Chapter 2 of 145", "kicker after Next chapter");
    assertEqual(pageNumber().page, 1, "page reset after chapter change");
    assertEqual(pageNumber().total, data[1].pages.length, "chapter 2 page total");
  });

  await test("previous chapter button navigates to previous chapter", () => {
    click("#prevCh");
    assertEqual(kickerText(), "Chapter 1 of 145", "kicker after Previous chapter");
    assertEqual(pageNumber().page, 1, "page reset after chapter change");
  });

  await test("search filters chapters by exact id", () => {
    setSearch("145");
    assertEqual($$(".chapter-item").length, 1, "filtered button count for '145'");
    assert(/Chapter 145/.test($(".chapter-item").textContent), "filtered result is not chapter 145");
    setSearch("");
    assertEqual($$(".chapter-item").length, 145, "button count after clearing search");
  });

  await test("search shows empty state for no matches", () => {
    setSearch("zzz-no-such-chapter-zzz");
    assertEqual($$(".chapter-item").length, 0, "button count for no-match query");
    assert(/No chapters found/.test($(".chapter-list").textContent), "missing no-results message");
    setSearch("");
  });

  await test("theme toggle changes data-theme", () => {
    const root = document.documentElement;
    const initial = root.getAttribute("data-theme");
    click("#themeBtn");
    const toggled = root.getAttribute("data-theme");
    assert(toggled !== initial, `data-theme did not change from ${initial}`);
    click("#themeBtn");
    assertEqual(root.getAttribute("data-theme"), initial, "data-theme after second toggle");
  });

  await test("font + button increases --reader-size", () => {
    const root = document.documentElement;
    const initial = root.style.getPropertyValue("--reader-size").trim();
    click("#fontUp");
    const increased = root.style.getPropertyValue("--reader-size").trim();
    assert(increased !== initial, `--reader-size did not change from ${initial}`);
    assertEqual(parseInt(increased, 10), parseInt(initial, 10) + 1, "--reader-size delta");
    click("#fontDown");
    assertEqual(root.style.getPropertyValue("--reader-size").trim(), initial, "--reader-size after reset");
  });

  await test("font - button decreases --reader-size", () => {
    const root = document.documentElement;
    const initial = parseInt(root.style.getPropertyValue("--reader-size"), 10);
    click("#fontDown");
    assertEqual(parseInt(root.style.getPropertyValue("--reader-size"), 10), initial - 1, "--reader-size delta");
    click("#fontUp");
  });

  await test("ArrowRight keyboard advances page", () => {
    openChapter(0);
    const before = pageNumber().page;
    key("ArrowRight");
    assertEqual(pageNumber().page, before + 1, "page after ArrowRight");
  });

  await test("ArrowLeft keyboard returns page", () => {
    const before = pageNumber().page;
    key("ArrowLeft");
    assertEqual(pageNumber().page, before - 1, "page after ArrowLeft");
  });

  await test("home button returns to hero", () => {
    openChapter(3);
    assert($(".reader-head"), "reader not open before home test");
    click("#homeBtn");
    assert($(".hero"), "hero not rendered after home click");
    assertEqual($(".hero h1").textContent.trim(), "Aab-e-Hayat", "hero title");
  });

  const rawData = fs.readFileSync(DATA_JS, "utf8");
  const rawApp = fs.readFileSync(APP_JS, "utf8");
  assert(rawData.length > 1000000, "data.js unexpectedly small");
  assert(rawApp.length > 1000, "app.js unexpectedly small");

  for (const artifact of ARTIFACTS) {
    await test(`data.js has no artifact string ${JSON.stringify(artifact)}`, () => {
      const hits = [];
      for (const c of data) {
        for (let i = 0; i < c.pages.length; i++) {
          if (String(c.pages[i]).includes(artifact)) hits.push(`chapter ${c.id} page ${i + 1}`);
        }
      }
      const inRaw = rawData.includes(artifact);
      assert(hits.length === 0 && !inRaw,
        `found ${hits.length} page hit(s)${inRaw ? " and in raw data.js" : ""}: ${hits.slice(0, 10).join("; ")}`);
    });
  }

  await test("no page HTML renders literal unescaped <p> tags", () => {
    const scratch = document.createElement("div");
    const hits = [];
    for (const c of data) {
      for (let i = 0; i < c.pages.length; i++) {
        scratch.innerHTML = c.pages[i];
        const text = scratch.textContent || "";
        if (/<\/?p\b/i.test(text) || /&lt;\/?p\b/i.test(c.pages[i])) {
          hits.push(`chapter ${c.id} page ${i + 1}`);
        }
      }
    }
    assert(hits.length === 0, `literal <p> text in ${hits.length} page(s): ${hits.slice(0, 10).join("; ")}`);
  });

  await test("no page HTML contains undefined", () => {
    const scratch = document.createElement("div");
    const hits = [];
    for (const c of data) {
      for (let i = 0; i < c.pages.length; i++) {
        scratch.innerHTML = c.pages[i];
        if (/\bundefined\b/.test(scratch.textContent || "") || /\bundefined\b/.test(c.pages[i])) {
          hits.push(`chapter ${c.id} page ${i + 1}`);
        }
      }
    }
    assert(hits.length === 0, `undefined in ${hits.length} page(s): ${hits.slice(0, 10).join("; ")}`);
  });

  await test("no uncaught runtime errors, rejections, or console errors", () => {
    const problems = [];
    if (windowErrors.length) problems.push(`window errors (${windowErrors.length}): ${windowErrors.join(" | ")}`);
    if (unhandledRejections.length) problems.push(`unhandled rejections (${unhandledRejections.length}): ${unhandledRejections.join(" | ")}`);
    if (consoleErrors.length) problems.push(`console errors (${consoleErrors.length}): ${consoleErrors.join(" | ")}`);
    if (jsdomErrors.length) problems.push(`jsdom errors (${jsdomErrors.length}): ${jsdomErrors.join(" | ")}`);
    assert(problems.length === 0, problems.join("\n"));
  });

  console.log("");
  console.log("----------------------------------------");
  console.log(`TOTAL: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);
  if (failed) {
    console.log("FAILED TESTS:");
    for (const r of results.filter((x) => !x.ok)) {
      console.log(`- ${r.name}: ${r.detail}`);
    }
  }
  console.log("----------------------------------------");

  dom.window.close();
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error("FATAL HARNESS ERROR:", err);
  process.exit(2);
});
