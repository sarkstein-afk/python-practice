/* Python 刷题 · 本地版
   判题三层：① 官方样例 ② 与参考答案的差分测试（离线、随机输入） ③ AI 评审（DeepSeek，可选）
*/
(() => {
  "use strict";

  const assetRoot = document.currentScript?.src || document.baseURI;
  const assetUrl = (path) => new URL(path, assetRoot).href;

  const QS = (window.QUESTIONS || []).slice().sort((a, b) => {
    const la = lessonNo(a.lesson), lb = lessonNo(b.lesson);
    return la - lb || a.id - b.id;
  });

  // ---------------- 工具 ----------------
  function lessonNo(t) {
    const m = /第\s*(\d+)\s*次/.exec(t || "");
    return m ? +m[1] : 999;
  }
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const stars = (n) => "★".repeat(Math.max(0, Math.min(5, n || 0))) || "—";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const STRICT_FMT_IDS = new Set([455, 461, 525, 550, 586]);

  function normText(s) {
    return String(s == null ? "" : s)
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t]+$/g, ""))
      .join("\n")
      .replace(/^\n+|\n+$/g, "");
  }
  const looseText = (s) => normText(s).split(/\s+/).filter(Boolean).join(" ");

  function sameOut(got, want, q = cur, allowRefLoose = false) {
    if (normText(got) === normText(want)) return { ok: true, why: "" };
    if (q && STRICT_FMT_IDS.has(q.id)) return { ok: false, why: "" };
    if ((allowRefLoose && q && q.refMode === "loose") || ($("#optLoose").checked && looseText(got) === looseText(want))) {
      if (looseText(got) === looseText(want)) return { ok: true, why: "内容一致（仅空格差异）" };
    }
    return { ok: false, why: "" };
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  }

  // ---------------- 状态 ----------------
  const scope = document.body.dataset.storageScope;
  const storagePrefix = scope ? `pypractice.${scope}` : "pypractice";
  const KEY = `${storagePrefix}.v1`;
  let ST = { code: {}, status: {}, fav: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) ST = Object.assign(ST, JSON.parse(raw));
  } catch (e) { /* ignore */ }
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { /* ignore */ }
  };

  const IS_LOCAL_HOST = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  const AI_KEY = `${storagePrefix}.ai`;
  let AI = { key: "", url: "https://api.deepseek.com/chat/completions", model: "deepseek-chat", local: null };
  try {
    const raw = localStorage.getItem(AI_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      AI = Object.assign(AI, { key: parsed.key || "", url: parsed.url || AI.url, model: parsed.model || AI.model, local: null });
    }
  } catch (e) { /* ignore */ }

  function syncAIBadge() {
    const badge = $("#aiMode");
    const cm = $("#chatModel");
    if (AI.local) {
      if (badge) { badge.textContent = "本机 AI · " + (AI.local.model || ""); badge.style.display = ""; }
      if (cm) cm.textContent = AI.local.model || "";
    } else if (AI.key) {
      if (badge) { badge.textContent = "AI · " + (AI.model || "deepseek-chat"); badge.style.display = ""; }
      if (cm) cm.textContent = AI.model || "";
    } else {
      if (badge) badge.style.display = "none";
      if (cm) cm.textContent = "";
    }
  }

  let filter = "all";
  let diffSel = 0;
  let keyword = "";
  let cur = null;

  const view = () => QS.filter((q) => {
    if (diffSel && q.difficulty !== diffSel) return false;
    const st = ST.status[q.id];
    if (filter === "todo" && st) return false;
    if (filter === "try" && st !== "try") return false;
    if (filter === "ac" && st !== "ac") return false;
    if (filter === "fav" && !ST.fav[q.id]) return false;
    if (filter === "nosample" && q.hasSample) return false;
    if (keyword) {
      const k = keyword.toLowerCase();
      const numberQuery = k.replace(/^#(?=\d)/, "");
      if (!q.name.toLowerCase().includes(k) && !String(q.id).includes(numberQuery)) return false;
    }
    return true;
  });

  // ---------------- 题单 ----------------
  function renderList() {
    const list = $("#list");
    const keepScroll = list.scrollTop;
    list.innerHTML = "";
    const arr = view();
    const groups = new Map();
    for (const q of arr) {
      if (!groups.has(q.lesson)) groups.set(q.lesson, []);
      groups.get(q.lesson).push(q);
    }
    if (!arr.length) list.appendChild(el("div", "empty", "没有匹配的题目"));
    for (const [lesson, items] of groups) {
      const g = el("div", "grp");
      const h = el("h4");
      h.appendChild(el("span", null, lesson || "未分课次"));
      h.appendChild(el("em", null, String(items.length)));
      g.appendChild(h);
      for (const q of items) {
        const st = ST.status[q.id];
        const stCls = st === "ac" ? " st-ac" : st === "try" ? " st-try" : "";
        const active = cur?.id === q.id;
        const row = el("button", "q" + stCls + (active ? " on" : ""));
        row.type = "button";
        if (active) row.setAttribute("aria-current", "true");
        row.dataset.id = q.id;
        row.appendChild(el("span", "no", "#" + q.id));
        row.appendChild(el("span", "nm", q.name || "（无标题）"));
        if (!q.hasSample) row.appendChild(el("span", "flag", "无样例"));
        row.appendChild(el("span", "st"));
        g.appendChild(row);
      }
      list.appendChild(g);
    }
    list.scrollTop = keepScroll;
    updateProgress();
  }

  function updateProgress() {
    const done = QS.filter((q) => ST.status[q.id] === "ac").length;
    $("#progTxt").textContent = `${done} / ${QS.length} 通过`;
    $("#progBar").style.width = QS.length ? (done / QS.length) * 100 + "%" : "0";
  }

  // ---------------- 题目 ----------------
  function renderDoc() {
    const doc = $("#doc");
    doc.innerHTML = "";
    if (!cur) { doc.appendChild(el("div", "empty", "从左侧选一道题开始")); return; }

    $("#qNo").textContent = "#" + cur.id;
    $("#qTitle").textContent = cur.name || "（无标题）";
    doc.appendChild(el("h1", null, cur.name || "（无标题）"));

    const meta = el("div", "meta");
    meta.appendChild(el("span", "tag", cur.lesson || "未分课次"));
    meta.appendChild(el("span", "tag d" + (cur.difficulty || 0), "难度 " + stars(cur.difficulty)));
    if (cur.score) meta.appendChild(el("span", "tag", cur.score + " 分"));
    if (!cur.hasSample) meta.appendChild(el("span", "tag warnTag", "无样例"));
    if (!cur.answer) meta.appendChild(el("span", "tag warnTag", "无参考答案"));
    const st = ST.status[cur.id];
    if (st === "ac" || st === "try") {
      const t = el("span", "tag", st === "ac" ? "✅ 已通过" : "● 尝试过");
      t.style.color = st === "ac" ? "var(--ok)" : "var(--warn)";
      meta.appendChild(t);
    }
    doc.appendChild(meta);

    block(doc, "题目描述", cur.desc);
    if (cur.inputSpec) block(doc, "输入格式", cur.inputSpec);
    if (cur.outputSpec) block(doc, "输出格式", cur.outputSpec);

    if (cur.hasSample) {
      const b = el("div", "block");
      const sampleTitle = cur.sampleTitle || "样例";
      b.appendChild(el("h3", null, sampleTitle));
      const grid = el("div", "sample");
      grid.appendChild(sampleBox(sampleTitle + "输入", cur.sampleIn));
      grid.appendChild(sampleBox(sampleTitle + "输出", cur.sampleOut));
      b.appendChild(grid);
      doc.appendChild(b);
    } else {
      const n = el("div", "block");
      n.appendChild(el("h3", null, "样例"));
      n.appendChild(el("div", "txt", "题库没有录入这题的样例，无法本地自动判分 —— 用右侧「🤖 AI 评审」判断。"));
      doc.appendChild(n);
    }

    if (cur.answer) {
      const d = el("details");
      d.appendChild(el("summary", null, "参考答案（先自己写，写完再对照）"));
      const body = el("div", "body");
      if (cur.refOk === false) {
        body.appendChild(el("div", "warn", "⚠️ 这道题的参考答案未能通过本题自带样例，答案可能有误，请以样例为准。"));
      }
      body.appendChild(el("pre", null, cur.answer));
      const btn = el("button", "btn", "填入编辑器");
      btn.style.marginTop = "8px";
      btn.onclick = () => {
        if (edValue().trim() && !confirm("会覆盖当前代码，继续？")) return;
        setEdValue(cur.answer);
        syncGutter();
        onCodeInput();
      };
      body.appendChild(btn);
      d.appendChild(body);
      doc.appendChild(d);
    } else {
      const d = el("details");
      d.appendChild(el("summary", null, "参考答案"));
      d.appendChild(el("div", "body", "题库里这道题没有录入参考答案。"));
      doc.appendChild(d);
    }

    if (cur.explain) {
      const d = el("details");
      d.appendChild(el("summary", null, "解析"));
      const body = el("div", "body");
      body.appendChild(el("pre", null, cur.explain));
      d.appendChild(body);
      doc.appendChild(d);
    }
    doc.scrollTop = 0;
  }

  function block(parent, title, text) {
    if (!text) return;
    const b = el("div", "block");
    b.appendChild(el("h3", null, title));
    b.appendChild(el("div", "txt", text));
    parent.appendChild(b);
  }
  function sampleBox(title, text) {
    const d = el("div");
    d.appendChild(el("b", null, title));
    d.appendChild(el("pre", null, text || "（空）"));
    return d;
  }

  // ---------------- 编辑器 ----------------
  const ta = () => $("#code");
  let saveTimer = null;
  let mon = null;   // Monaco 实例；为 null 时退回 textarea
  let judging = false;

  const edValue = () => (mon ? mon.getValue() : ta().value);
  function setEdValue(v) {
    if (mon) {
      if (mon.getValue() !== v) mon.setValue(v);
      mon.getModel().setEOL(0);          // 统一 LF，避免 \r\n 混进代码
    } else {
      ta().value = v;
    }
  }
  function edFocus() { if (mon) mon.focus(); else ta().focus(); }

  function syncGutter() {
    if (mon) return;
    const n = ta().value.split("\n").length;
    const g = $("#gutter");
    if (g.childElementCount !== n) {
      g.innerHTML = "";
      for (let i = 1; i <= n; i++) g.appendChild(el("div", null, String(i)));
    }
    g.scrollTop = ta().scrollTop;
  }
  function onCodeInput() {
    if (!cur) return;
    ST.code[cur.id] = edValue();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
    syncGutter();
  }
  function loadCode() {
    setEdValue((cur && ST.code[cur.id]) || "");
    syncGutter();
    if (!mon) ta().scrollTop = 0;
  }

  ta().addEventListener("input", () => { onCodeInput(); acUpdate(); });
  ta().addEventListener("scroll", () => { $("#gutter").scrollTop = ta().scrollTop; });
  ta().addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === " ") { e.preventDefault(); acUpdate(true); return; }
    if (acKey(e)) return;
    if (e.key === "Tab") {
      e.preventDefault();
      const t = ta(), s = t.selectionStart, en = t.selectionEnd;
      if (e.shiftKey) {
        const ls = t.value.lastIndexOf("\n", s - 1) + 1;
        const seg = t.value.slice(ls, en);
        const cut = seg.replace(/^( {1,4}|\t)/gm, "");
        t.value = t.value.slice(0, ls) + cut + t.value.slice(en);
        t.selectionStart = t.selectionEnd = Math.max(ls, s - (seg.length - cut.length));
      } else if (s !== en && t.value.slice(s, en).includes("\n")) {
        const ls = t.value.lastIndexOf("\n", s - 1) + 1;
        const seg = t.value.slice(ls, en);
        const add = seg.replace(/^/gm, "    ");
        t.value = t.value.slice(0, ls) + add + t.value.slice(en);
        t.selectionStart = s + 4;
        t.selectionEnd = en + add.length - seg.length;
      } else {
        t.value = t.value.slice(0, s) + "    " + t.value.slice(en);
        t.selectionStart = t.selectionEnd = s + 4;
      }
      onCodeInput();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      const t = ta(), s = t.selectionStart;
      const ls = t.value.lastIndexOf("\n", s - 1) + 1;
      const line = t.value.slice(ls, s);
      const indent = (/^\s*/.exec(line) || [""])[0];
      const extra = /:\s*$/.test(line) ? "    " : "";
      if (indent || extra) {
        e.preventDefault();
        const ins = "\n" + indent + extra;
        t.value = t.value.slice(0, s) + ins + t.value.slice(t.selectionEnd);
        t.selectionStart = t.selectionEnd = s + ins.length;
        onCodeInput();
      }
    }
  });

  // ---------------- 代码补全 ----------------
  const PY_KW = ("False None True and as assert async await break class continue def del elif "
    + "else except finally for from global if import in is lambda nonlocal not or pass raise "
    + "return try while with yield match case").split(" ");
  const PY_BUILTIN = ("abs all any ascii bin bool breakpoint bytearray bytes callable chr "
    + "classmethod compile complex delattr dict dir divmod enumerate eval exec filter float "
    + "format frozenset getattr globals hasattr hash help hex id input int isinstance "
    + "issubclass iter len list locals map max memoryview min next object oct open ord pow "
    + "print property range repr reversed round set setattr slice sorted staticmethod str "
    + "sum super tuple type vars zip").split(" ");
  const PY_MODS = {
    math: "sqrt ceil floor fabs pow log log10 exp pi e sin cos tan asin acos atan atan2 gcd factorial hypot".split(" "),
    random: "random randint randrange choice choices shuffle sample uniform seed".split(" "),
    sys: "stdin stdout stderr argv exit setrecursionlimit maxsize version".split(" "),
    os: "path listdir getcwd mkdir remove rename".split(" "),
    string: "ascii_letters ascii_lowercase ascii_uppercase digits hexdigits punctuation".split(" "),
    itertools: "product permutations combinations accumulate groupby chain repeat cycle count".split(" "),
    collections: "Counter defaultdict deque OrderedDict namedtuple".split(" "),
    re: "match search findall finditer sub split compile".split(" "),
  };
  const PY_METHODS = {
    "字符串": "capitalize casefold center count encode endswith expandtabs find format index isalnum isalpha isdigit islower isnumeric isspace istitle isupper join ljust lower lstrip partition removeprefix removesuffix replace rfind rindex rjust rpartition rsplit rstrip split splitlines startswith strip swapcase title upper zfill".split(" "),
    "列表": "append clear copy count extend index insert pop remove reverse sort".split(" "),
    "字典": "clear copy fromkeys get items keys pop popitem setdefault update values".split(" "),
    "集合": "add clear copy difference discard intersection issubset issuperset pop remove symmetric_difference union update".split(" "),
  };
  const SNIPPETS = [
    { label: "for_range", insert: "for i in range(n):\n    ", snip: "for ${1:i} in range(${2:n}):\n    $0", caret: -1, desc: "for i in range(n)" },
    { label: "for_in", insert: "for x in :\n    ", snip: "for ${1:x} in ${2:seq}:\n    $0", caret: 9, desc: "for x in …" },
    { label: "while_true", insert: "while True:\n    ", snip: "while True:\n    $0", caret: -1, desc: "while True" },
    { label: "if_block", insert: "if :\n    ", snip: "if ${1:cond}:\n    $0", caret: 3, desc: "if 分支" },
    { label: "elif_block", insert: "elif :\n    ", snip: "elif ${1:cond}:\n    $0", caret: 5, desc: "elif 分支" },
    { label: "else_block", insert: "else:\n    ", snip: "else:\n    $0", caret: -1, desc: "else 分支" },
    { label: "def_func", insert: "def ():\n    ", snip: "def ${1:func}(${2:}):\n    $0", caret: 4, desc: "def 函数" },
    { label: "try_except", insert: "try:\n    \nexcept Exception as e:\n    print(e)", snip: "try:\n    $0\nexcept Exception as e:\n    print(e)", caret: 9, desc: "try/except" },
    { label: "read_int", insert: "int(input())", snip: "int(input())$0", caret: -1, desc: "读一个整数" },
    { label: "read_ints", insert: "list(map(int, input().split()))", snip: "list(map(int, input().split()))$0", caret: -1, desc: "读一行整数" },
    { label: "read_line", insert: "input().strip()", snip: "input().strip()$0", caret: -1, desc: "读一行字符串" },
    { label: "print_sep", insert: 'print(*, sep=" ")', snip: 'print(*${1:ans}, sep=" ")$0', caret: 6, desc: "空格分隔输出" },
  ];

  const acEl = $("#ac");
  const KIND_ORDER = "变量 内置 片段 模块 关键字 方法";
  const KIND_BADGE = { 变量: "变", 关键字: "语", 内置: "内", 模块: "模", 方法: "方", 片段: "片", 函数: "函", 类: "类", 参数: "参" };
  const JEDI_KIND = {
    function: "函数", method: "函数", class: "类", instance: "变量", param: "参数",
    keyword: "关键字", statement: "变量", module: "模块", property: "变量", path: "变量",
  };
  const WORD_CH = /[A-Za-z0-9_]/;
  let acOpen = false, acItems = [], acIndex = 0, acStart = 0, acEnd = 0, acMirror = null;
  let acJedi = false, acPending = null, acReqTimer = null, acSeq = 0, acHint = "";

  const acEnabled = () => ($("#optAC") ? $("#optAC").checked : true);

  /** 光标所在标识符的完整范围（含光标右侧那一截）——VS Code 也是整词替换，不是只替换光标左边 */
  function wordRange(text, pos) {
    let s = pos, e = pos;
    while (s > 0 && WORD_CH.test(text[s - 1])) s -= 1;
    while (e < text.length && WORD_CH.test(text[e])) e += 1;
    return { start: s, end: e, prefix: text.slice(s, pos) };
  }

  /** 是否在注释/字符串里：VS Code 默认不在这些地方自动弹补全 */
  function scanContext(text, pos) {
    let i = text.lastIndexOf("\n", pos - 1) + 1;
    let quote = null, esc = false;
    for (; i < pos; i += 1) {
      const ch = text[i];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === "#") return { inComment: true, inString: false };
      if (ch === '"' || ch === "'") quote = ch;
    }
    return { inComment: false, inString: !!quote };
  }

  /** 子序列模糊匹配（VS Code 的 filterText 同思路），分越高越靠前；-1 表示不匹配 */
  function fuzzyScore(query, target) {
    if (!query) return 1;
    const q = query.toLowerCase();
    const t = target.toLowerCase();
    let qi = 0, score = 0, last = -2, run = 0;
    for (let i = 0; i < t.length && qi < q.length; i += 1) {
      if (t[i] !== q[qi]) continue;
      let add = 10;
      if (i === last + 1) { run += 1; add += 8 + run * 2; } else { run = 0; }
      if (i === 0 || t[i - 1] === "_") add += 12;
      if (target[i] === query[qi]) add += 2;
      score += add;
      last = i;
      qi += 1;
    }
    if (qi < q.length) return -1;
    return score - (t.length - q.length) * 0.5;
  }

  function collectVars(code) {
    const set = new Set();
    let m;
    const patterns = [/\b([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)/g,
      /\bdef\s+([A-Za-z_][A-Za-z0-9_]*)/g,
      /\bfor\s+([A-Za-z_][A-Za-z0-9_]*)/g];
    for (const re of patterns) {
      while ((m = re.exec(code))) set.add(m[1]);
    }
    return set;
  }

  const METHOD_GROUP = { str: "字符串", list: "列表", dict: "字典", set: "集合" };
  const FREQ = ("split strip replace join lower upper append sort get items keys values add pop index "
    + "count find startswith endswith format isdigit isalpha read input print range len int "
    + "sqrt ceil floor fabs pow gcd factorial hypot").split(" ");
  const freqRank = (n) => { const i = FREQ.indexOf(n); return i < 0 ? 99 : i; };

  function methodList(recv) {
    const order = recv === "list" ? ["list", "str", "dict", "set"]
      : recv === "dict" ? ["dict", "str", "list", "set"]
        : recv === "set" ? ["set", "str", "list", "dict"]
          : ["str", "list", "dict", "set"];
    const out = [];
    order.forEach((t, gi) => {
      (PY_METHODS[METHOD_GROUP[t]] || []).forEach((n) => {
        out.push({ label: n, kind: "方法", pri: gi === 0 ? 0 : 1, paren: true });
      });
    });
    return out;
  }

  function buildCandidates(query, recv) {
    const seen = new Set();
    const pick = (arr) => {
      const out = [];
      arr.forEach((o) => {
        const sc = fuzzyScore(query, o.label);
        if (sc < 0 || seen.has(o.label)) return;
        seen.add(o.label);
        out.push(Object.assign({ score: sc }, o));
      });
      return out;
    };

    if (recv && recv.indexOf("mod:") === 0) {
      const mod = recv.slice(4);
      const arr = (PY_MODS[mod] || []).map((n, i) => ({
        label: n, kind: "模块", pri: 0, paren: true, ord: i,
      }));
      return pick(arr).sort((a, b) => b.score - a.score || a.ord - b.ord).slice(0, 40);
    }

    if (recv) {
      return pick(methodList(recv))
        .sort((a, b) => b.score - a.score || a.pri - b.pri
          || freqRank(a.label) - freqRank(b.label) || a.label.localeCompare(b.label))
        .slice(0, 40);
    }

    const all = [];
    collectVars(edValue()).forEach((v) => { if (v !== query) all.push({ label: v, kind: "变量", insert: v }); });
    PY_KW.forEach((k) => all.push({ label: k, kind: "关键字", insert: k }));
    PY_BUILTIN.forEach((b) => all.push({
      label: b, kind: "内置", insert: b, paren: !/^(True|False|None)$/.test(b),
    }));
    Object.keys(PY_MODS).forEach((m) => all.push({ label: m, kind: "模块", insert: m }));
    SNIPPETS.forEach((s) => all.push({
      label: s.label, kind: "片段", insert: s.insert, caret: s.caret, desc: s.desc, snippet: true,
    }));

    return pick(all)
      .sort((a, b) => b.score - a.score
        || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
        || freqRank(a.label) - freqRank(b.label)
        || a.label.length - b.label.length)
      .slice(0, 40);
  }

  /** 点号前面到底是个什么东西：字符串/列表/字典/集合/模块/数字/未知 */
  function inferReceiver(before) {
    const s = before.slice(0, -1);
    if (/["']\s*$/.test(s)) return "str";
    if (/\)\s*$/.test(s)) {
      let depth = 0, i = s.length - 1;
      for (; i >= 0; i -= 1) {
        if (s[i] === ")") depth += 1;
        else if (s[i] === "(") { depth -= 1; if (depth === 0) break; }
      }
      const callee = (s.slice(0, i).match(/([A-Za-z_][A-Za-z0-9_]*)\s*$/) || [])[1] || "";
      if (/^(input|str|repr|chr|format|join|strip|lstrip|rstrip|lower|upper|replace|title|capitalize|zfill|center|split|read|readline|decode)$/.test(callee)) return "str";
      if (/^(sorted|list|readlines)$/.test(callee)) return "list";
      if (/^(dict|Counter|defaultdict)$/.test(callee)) return "dict";
      if (/^set$/.test(callee)) return "set";
      return "any";
    }
    if (/\}\s*$/.test(s)) return "dict";
    if (/\]\s*$/.test(s)) return "list";
    const m = /([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(s);
    if (m) return PY_MODS[m[1]] ? "mod:" + m[1] : "any";
    if (/[0-9]\s*$/.test(s)) return "num";   // 123. 不是成员访问
    return "any";
  }

  function caretXY() {
    const t = ta();
    if (!acMirror) {
      acMirror = document.createElement("div");
      acMirror.style.cssText = "position:absolute;visibility:hidden;white-space:pre;top:0;left:0;pointer-events:none";
      t.parentNode.appendChild(acMirror);
    }
    const cs = getComputedStyle(t);
    acMirror.style.font = cs.font;
    acMirror.style.padding = cs.padding;
    acMirror.style.letterSpacing = cs.letterSpacing;
    acMirror.style.tabSize = cs.tabSize;
    acMirror.textContent = t.value.slice(0, t.selectionStart);
    const span = document.createElement("span");
    span.textContent = "\u200b";
    acMirror.appendChild(span);
    const x = t.offsetLeft + span.offsetLeft - t.scrollLeft;
    const y = t.offsetTop + span.offsetTop - t.scrollTop;
    const lh = parseFloat(cs.lineHeight) || 21;
    return { left: x, top: y + lh };
  }

  function acClose() {
    acOpen = false;
    acItems = [];
    acHint = "";
    if (acEl) { acEl.style.display = "none"; acEl.innerHTML = ""; }
  }

  function acRender() {
    if (!acItems.length) { acClose(); return; }
    acEl.innerHTML = acHint ? `<div class="ac-tip">${esc(acHint)}</div>` : "";
    acItems.forEach((it, i) => {
      const row = el("div", "ac-row" + (i === acIndex ? " on" : ""));
      row.appendChild(el("span", "ac-k", KIND_BADGE[it.kind] || it.kind.slice(0, 1)));
      row.appendChild(el("span", "ac-nm", it.label));
      row.appendChild(el("span", "ac-d", it.snippet ? it.desc : (it.desc || (it.paren ? "()" : it.kind))));
      row.onmouseenter = () => {
        acIndex = i;
        [...acEl.children].forEach((c, j) => c.classList.toggle("on", j === i));
      };
      row.onmousedown = (e) => { e.preventDefault(); acIndex = i; acAccept(); };
      acEl.appendChild(row);
    });
    acEl.style.display = "block";
    acOpen = true;
    const on = acEl.querySelector(".ac-row.on");
    if (on) on.scrollIntoView({ block: "nearest" });
  }

  function acUpdate(force) {
    if (mon) return;                      // Monaco 有原生补全，自绘弹层停用
    const t = ta();
    if (!acEnabled()) { acClose(); return; }
    const pos = t.selectionStart;
    if (pos !== t.selectionEnd) { acClose(); return; }
    const text = t.value;
    const ctx = scanContext(text, pos);
    if (!force && (ctx.inComment || ctx.inString)) { acClose(); return; }

    const wr = wordRange(text, pos);
    const beforeWord = text.slice(0, wr.start);
    const dot = beforeWord.length > 0 && beforeWord[beforeWord.length - 1] === ".";
    const recv = dot ? inferReceiver(beforeWord) : "";
    if (recv === "num") { acClose(); return; }
    if (!force && !wr.prefix && !dot) { acClose(); return; }

    const items = buildCandidates(wr.prefix, recv);
    if (!items.length) { acClose(); return; }

    acHint = recv && recv.indexOf("mod:") === 0 ? recv.slice(4) + " 模块"
      : recv === "str" ? "str 的方法"
        : recv === "list" ? "list 的方法"
          : recv === "dict" ? "dict 的方法"
            : recv === "set" ? "set 的方法"
              : recv === "any" ? "" : "";
    acStart = wr.start;
    acEnd = wr.end;
    acItems = items;
    acIndex = 0;
    const xy = caretXY();
    acEl.style.left = Math.max(0, Math.min(xy.left, t.offsetLeft + t.clientWidth - 250)) + "px";
    acEl.style.top = xy.top + "px";
    acRender();
    acScheduleJedi(wr.prefix, recv, pos);
  }

  /** 先用启发式列表秒出，再让 jedi 算一遍类型并替换 —— VS Code 也是异步出结果 */
  function acScheduleJedi(query, recv, pos) {
    if (!acJedi) return;
    clearTimeout(acReqTimer);
    acPending = { query, recv, pos };
    acReqTimer = setTimeout(() => {
      if (!acOpen || !acPending) return;
      const t = ta();
      if (t.selectionStart !== pos) return;
      const text = t.value;
      const line = text.slice(0, pos).split("\n").length;
      const column = pos - (text.lastIndexOf("\n", pos - 1) + 1);
      window.__jediSentAt = performance.now();
      worker.postMessage({ type: "complete", id: ++acSeq, code: text, line, column });
    }, 70);
  }

  function acOnJedi(m) {
    if (window.__jediSentAt) window.__jediMs = Math.round(performance.now() - window.__jediSentAt);
    if (!acOpen || !acPending || m.error) return;
    const t = ta();
    if (t.selectionStart !== acPending.pos) return;
    const q = acPending.query;
    const seen = new Set();
    const list = [];
    (m.items || []).forEach((it) => {
      if (it.name.indexOf("__") === 0 && q.indexOf("__") !== 0) return;   // 默认不显示 dunder
      let kind = JEDI_KIND[it.type] || "变量";
      if (acPending.recv && it.type === "function") kind = "方法";
      const sc = fuzzyScore(q, it.name);
      if (sc < 0 || seen.has(it.name)) return;
      seen.add(it.name);
      list.push({
        label: it.name, kind, insert: it.name,
        kpri: (kind === "函数" || kind === "方法" || kind === "类") ? 0 : 1,
        paren: kind === "函数" || kind === "方法" || kind === "类",
        desc: it.desc ? String(it.desc).replace(/^def\s+/, "")
          .replace(new RegExp("^" + it.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*"), "") : "",
        score: sc,
      });
    });
    if (!acPending.recv) {
      SNIPPETS.forEach((s) => {
        const sc = fuzzyScore(q, s.label);
        if (sc < 0 || seen.has(s.label)) return;
        seen.add(s.label);
        list.push({
          label: s.label, kind: "片段", insert: s.insert, caret: s.caret,
          desc: s.desc, snippet: true, score: sc - 60,
        });
      });
    }
    if (!list.length) return;
    if (m.hint) acHint = m.hint + " 的方法";
    acItems = list.sort((a, b) => b.score - a.score
      || (a.kpri || 0) - (b.kpri || 0)
      || freqRank(a.label) - freqRank(b.label)
      || a.label.length - b.label.length
      || a.label.localeCompare(b.label)).slice(0, 40);
    acIndex = 0;
    acRender();
  }

  function acMove(d) {
    if (!acItems.length) return;
    acIndex = (acIndex + d + acItems.length) % acItems.length;
    [...acEl.children].forEach((c, i) => c.classList.toggle("on", i === acIndex));
    const on = acEl.children[acIndex];
    if (on) on.scrollIntoView({ block: "nearest" });
  }

  function acAccept() {
    const it = acItems[acIndex];
    if (!it) { acClose(); return; }
    const t = ta();
    const head = t.value.slice(0, acStart);
    const tail = t.value.slice(acEnd);
    let text = it.insert != null ? it.insert : it.label;
    let caret = -1;

    if (it.snippet) {
      const lineStart = head.lastIndexOf("\n") + 1;
      const indent = (/^[ \t]*/.exec(head.slice(lineStart)) || [""])[0];
      if (indent) text = text.replace(/\n(?!$)/g, "\n" + indent);
      caret = it.caret != null && it.caret >= 0 ? it.caret : text.length;
    } else if (it.paren && !/^[（(]/.test(tail)) {
      text = it.label + "()";
      caret = it.label.length + 1;
    } else {
      caret = text.length;
    }

    t.value = head + text + tail;
    t.selectionStart = t.selectionEnd = acStart + (caret >= 0 ? caret : text.length);
    acClose();
    onCodeInput();
  }

  function acKey(e) {
    if (!acOpen) return false;
    if (e.key === "ArrowDown") { e.preventDefault(); acMove(1); return true; }
    if (e.key === "ArrowUp") { e.preventDefault(); acMove(-1); return true; }
    if (e.key === "Enter" || e.key === "Tab") {
      if (!acItems.length) return false;
      e.preventDefault(); acAccept(); return true;
    }
    if (e.key === "Escape") { e.preventDefault(); acClose(); return true; }
    return false;
  }
  const acWaiters = new Map();
  let acReqId = 0;
  function jediRequest(code, line, column) {
    if (!acJedi || !worker) return Promise.resolve(null);
    const id = ++acReqId;
    return new Promise((resolve) => {
      acWaiters.set(id, resolve);
      worker.postMessage({ type: "complete", id, code, line, column });
      setTimeout(() => {
        if (acWaiters.has(id)) { acWaiters.delete(id); resolve(null); }
      }, 4000);
    });
  }

  ta().addEventListener("blur", () => setTimeout(acClose, 150));
  ta().addEventListener("click", () => acClose());
  ta().addEventListener("scroll", () => { if (acOpen) acClose(); });
  if ($("#optAC")) $("#optAC").addEventListener("change", () => {
    acClose();
    if (mon) {
      const on = $("#optAC").checked;
      mon.updateOptions({ quickSuggestions: { other: on, comments: false, strings: false }, suggestOnTriggerCharacters: on });
    }
  });

  // ---------------- 运行环境 ----------------
  let worker = null, ready = false, seq = 0;
  const pending = new Map();

  function spawn() {
    ready = false;
    worker = new Worker(assetUrl("runner.js?v=3"), { type: "module" });
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === "ready") {
        ready = true;
        acJedi = !!m.jedi;
        const mode = $("#acMode");
        if (mode) { mode.textContent = acJedi ? "jedi" : "静态"; mode.title = m.jediError || ""; }
        hideBoot();
        return;
      }
      if (m.type === "jedi") {
        acJedi = !!m.jedi;
        const mode = $("#acMode");
        if (mode) { mode.textContent = acJedi ? "jedi" : "静态"; mode.title = m.jediError || ""; }
        return;
      }
      if (m.type === "complete") {
        const w = acWaiters.get(m.id);
        if (w) { acWaiters.delete(m.id); w(m); }
        if (!mon) acOnJedi(m);
        return;
      }
      if (m.type === "case-start") {
        const p = pending.get(m.id);
        if (p && p.onCaseStart) p.onCaseStart(m.index);
        return;
      }
      if (m.type === "case-done") {
        const p = pending.get(m.id);
        if (p && p.onCaseDone) p.onCaseDone(m.index, m.result);
        return;
      }
      if (m.type === "error") {
        if (m.id && pending.has(m.id)) {
          const p = pending.get(m.id);
          pending.delete(m.id);
          p.reject(new Error(m.message || "运行环境错误"));
          return;
        }
        showBootError(m.message);
        return;
      }
      const p = pending.get(m.id);
      if (p) { pending.delete(m.id); p.resolve(m); }
    };
    worker.onerror = (e) => showBootError(e.message || "worker 加载失败");
    worker.postMessage({ type: "init" });
  }

  async function waitReady(limit = 120000) {
    if (ready) return;
    const t0 = Date.now();
    while (!ready) {
      if (Date.now() - t0 > limit) throw new Error("运行环境启动超时");
      await sleep(200);
    }
  }

  async function runOnce(code, stdins, timeout = 9000, opts = {}) {
    await waitReady();
    const perCaseMs = opts.perCaseMs || 3000;
    const allowPartial = !!opts.allowPartial;
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const partial = [];
      let activeIndex = 0;
      let timer = null;
      const armTimer = (ms) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          pending.delete(id);
          try { worker.terminate(); } catch (e) { /* ignore */ }
          spawn();
          if (allowPartial) {
            resolve({ results: partial, timedOut: true, timedOutIndex: activeIndex, perCaseMs });
          } else {
            reject(new Error("TIMEOUT"));
          }
        }, ms);
      };
      // 初始排队等待时间放宽，防止后台 jedi 解压耗时误判为用户代码超时
      armTimer(Math.max(timeout, 12000));
      pending.set(id, {
        onCaseStart: (idx) => {
          activeIndex = idx;
          armTimer(perCaseMs);
          if (opts.onProgress) opts.onProgress(idx, stdins.length);
        },
        onCaseDone: (idx, res) => {
          partial[idx] = res;
          armTimer(Math.max(perCaseMs, 5000));
        },
        resolve: (m) => { clearTimeout(timer); resolve(m); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      worker.postMessage({ type: "run", id, code, stdins });
    });
  }

  function hideBoot() { const b = $("#boot"); if (b) b.style.display = "none"; }
  function showBootError(msg) {
    const b = $("#boot");
    if (!b) return;
    b.style.display = "flex";
    const tip = location.protocol === "file:"
      ? "当前是 file:// 直接打开，浏览器安全策略不允许加载本地 WebAssembly。请双击「启动刷题.bat」或通过在线网址访问。"
      : IS_LOCAL_HOST
        ? "请确认：① 是用「启动刷题.bat」打开；② pyodide 文件夹完整（约 13MB）。"
        : "可能是首次下载 Python 运行时（约 10MB）时网络中断，请点击「刷新重试」。";
    b.innerHTML = `<div class="box">
      <h2>Python 运行环境未能就绪</h2>
      <p>${esc(String(msg || "").slice(0, 300))}</p>
      <p>${esc(tip)}</p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:16px">
        <button class="btn primary" id="bootRetry">刷新重试</button>
        <button class="btn" id="bootSkip">仅浏览题库</button>
      </div>
    </div>`;
    const r = $("#bootRetry"), s = $("#bootSkip");
    if (r) r.onclick = () => location.reload();
    if (s) s.onclick = () => hideBoot();
  }

  // ---------------- 随机输入生成（差分测试用） ----------------
  /** 从题面里抠出大致的数值范围（只在样例本身满足时才会用来夹逼） */
  function parseBounds(q) {
    const txt = ((q && q.desc) || "") + "\n" + ((q && q.inputSpec) || "");
    let lo = null, hi = null;
    const num = (s) => parseInt(String(s).replace(/,/g, ""), 10);
    let m;
    const reRange = /(\d[\d,]*)\s*(?:<=|≤|<)\s*[A-Za-z]\w*\s*(?:<=|≤|<)\s*(\d[\d,]*)/g;
    while ((m = reRange.exec(txt))) {
      const a = num(m[1]), b = num(m[2]);
      lo = lo == null ? a : Math.min(lo, a);
      hi = hi == null ? b : Math.max(hi, b);
    }
    const reLo = /(\d[\d,]*)\s*(?:<=|≤|<)\s*[A-Za-z]\w*/g;
    while ((m = reLo.exec(txt))) { const a = num(m[1]); lo = lo == null ? a : Math.min(lo, a); }
    const reHi = /[A-Za-z]\w*\s*(?:<=|≤|<)\s*(\d[\d,]*)/g;
    while ((m = reHi.exec(txt))) { const b = num(m[1]); hi = hi == null ? b : Math.max(hi, b); }
    const reLe = /不超过\s*(\d[\d,]*)|小于\s*(\d[\d,]*)|(\d[\d,]*)\s*以内/g;
    while ((m = reLe.exec(txt))) {
      const g = m[1] || m[2] || m[3];
      if (g) { const b = num(g); hi = hi == null ? b : Math.max(hi, b); }
    }
    return { lo, hi };
  }

  function mutToken(tok, lo, hi) {
    if (/^-?\d+$/.test(tok)) {
      const v = parseInt(tok, 10);
      // 0/1 多半是开关、标志位：只在 0/1 之间翻
      if (v === 0 || v === 1) return Math.random() < 0.5 ? "0" : "1";
      let pool;
      if (v > 1) pool = [v, v + 1, Math.max(2, v - 1), v * 2];
      else pool = [v, v - 1, v + 1, 0];
      let x = pool[Math.floor(Math.random() * pool.length)];
      if (lo != null) x = Math.max(x, lo);
      if (hi != null) x = Math.min(x, hi);
      if (hi != null && lo != null && hi < lo) x = lo;
      if (Math.abs(x) > 200000) x = Math.abs(v) + Math.floor(Math.random() * 9);
      return String(x);
    }
    if (/^-?\d*\.\d+$/.test(tok)) {
      const dec = (tok.split(".")[1] || "").length;
      const v = parseFloat(tok);
      let x = v * (0.5 + Math.random() * 1.5) + (Math.random() < 0.3 ? 1 : 0);
      if (lo != null) x = Math.max(x, lo);
      if (hi != null) x = Math.min(x, hi);
      return x.toFixed(dec);
    }
    if (/^[A-Za-z]+$/.test(tok)) {
      if (tok.length === 1) return "yn".includes(tok.toLowerCase())
        ? (Math.random() < 0.5 ? "y" : "n") : tok;
      const len = Math.max(2, Math.min(10, tok.length + (Math.random() < 0.4 ? 1 : 0)));
      let s = "";
      for (let i = 0; i < len; i++) s += String.fromCharCode(97 + Math.floor(Math.random() * 26));
      return /^[A-Z]/.test(tok) ? s[0].toUpperCase() + s.slice(1) : s;
    }
    return tok;
  }

  const mutLine = (line, lo, hi) =>
    line.trim().split(/\s+/).filter(Boolean).map((t) => mutToken(t, lo, hi)).join(" ");

  function genVariants(sample, n = 6, q = null) {
    const text = String(sample || "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
    if (!text.trim()) return [];

    // 只有样例数值本身就在范围内时，才用这个范围夹逼，避免误伤
    let lo = null, hi = null;
    const nums = (text.match(/\d+/g) || []).map(Number);
    if (nums.length) {
      const b = parseBounds(q);
      if (b.lo != null && Math.min(...nums) >= b.lo) lo = b.lo;
      if (b.hi != null && Math.max(...nums) <= b.hi) hi = b.hi;
      if (lo != null && hi != null && hi < lo) { lo = null; hi = null; }
    }

    const lines = text.split("\n");
    const head = /^\d+$/.test(lines[0].trim()) ? parseInt(lines[0].trim(), 10) : -1;
    const countPrefixed = head > 0 && head <= 60 && lines.length - 1 === head;

    const make = () => {
      if (!countPrefixed) return lines.map((l) => mutLine(l, lo, hi)).join("\n");
      const k = 1 + Math.floor(Math.random() * Math.min(9, head + 2));
      const body = lines.slice(1);
      const out = [String(k)];
      for (let i = 0; i < k; i++) out.push(mutLine(body[i % body.length], lo, hi));
      return out.join("\n");
    };

    const set = new Set();
    let guard = 0;
    while (set.size < n && guard++ < 80) {
      const v = make();
      if (v !== text) set.add(v);
    }
    return [...set];
  }
  // ---------------- 判题 ----------------
  function setResult(html) { $("#resultBody").innerHTML = html; }

  const caseHtml = (label, ok, why, extra) => `
    <div class="case ${ok ? "ok" : "no"}">
      <div class="ch">${ok ? "✔" : "✘"} ${esc(label)}${why ? " · " + esc(why) : ""}</div>
      ${extra ? `<div class="cb">${extra}</div>` : ""}
    </div>`;

  async function judge() {
    const q = cur;                        // 冻结本次评测的题目
    if (!q) return;
    if (judging) return;
    const code = edValue();
    if (!code.trim()) return toast("先写点代码吧");

    judging = true;
    showTab("run");
    const live = () => cur === q;

    // ---- 快路径：有预生成测试集就直接跑，不调用模型、不做随机生成 ----
    const preset = (window.TESTS && window.TESTS[String(q.id)]) || null;
    if (preset && preset.length) {
      $("#btnRun").disabled = true;
      $("#btnAI").disabled = true;
      $("#runState").textContent = "运行中…";
      setResult('<div class="empty">正在跑预生成的测试点…</div>');
      try {
        const out = await runOnce(code, preset.map((t) => t.in), 4000 + preset.length * 1200, {
          allowPartial: true,
          perCaseMs: 3000,
          onProgress: (idx, total) => { if (live()) $("#runState").textContent = `运行中 (${idx + 1}/${total})…`; },
        });
        let pass = 0;
        let html = `<div class="sect">${preset.length} 组内置测试点 · 浏览器判分</div>`;
        preset.forEach((t, i) => {
          const isSample = i === 0 && q.hasSample && normText(t.in) === normText(q.sampleIn);
          const label = isSample ? `测试点 1（${q.sampleTitle || "样例"}）` : `测试点 ${i + 1}`;
          if (out.timedOut && i === out.timedOutIndex) {
            const sec = ((out.perCaseMs || 3000) / 1000).toFixed(1).replace(/\.0$/, "");
            const extra = `<div><span class="lbl">输入：</span><span class="exp">${esc(t.in.replace(/\n/g, " ⏎ "))}</span></div>
                           <div><span class="lbl">期望：</span><span class="exp">${esc(t.out)}</span></div>
                           <div style="margin-top:6px;color:#fca5a5">代码在该组输入下运行超过 ${sec} 秒未结束，疑似陷入死循环（例如输入为 0 或负数时 while 条件恒成立）。运行环境已自动重启，请检查循环终止条件。</div>`;
            html += caseHtml(label, false, "运行超时（疑似死循环）", extra);
            return;
          }
          if (out.timedOut && i > out.timedOutIndex) {
            html += caseHtml(label, false, "未执行（前序测试点已超时）", "");
            return;
          }
          const r = out.results[i] || { out: "", exc: "运行结果缺失" };
          const s = sameOut(r.out, t.out, q, isSample);
          const ok = !r.exc && s.ok;
          if (ok) pass += 1;
          let extra = "";
          if (!ok) {
            extra = `<div><span class="lbl">输入：</span><span class="exp">${esc(t.in.replace(/\n/g, " ⏎ "))}</span></div>
                     <div><span class="lbl">期望：</span><span class="exp">${esc(t.out)}</span></div>
                     <div><span class="lbl">实际：</span><span class="got">${esc(r.out) || "（无输出）"}</span></div>`;
            if (r.exc) extra += `<div style="margin-top:6px;color:#fca5a5">${esc(r.exc)}</div>`;
          }
          html += caseHtml(label, ok, r.exc ? "运行异常" : s.why, extra);
        });
        const allOk = !out.timedOut && pass === preset.length;
        ST.status[q.id] = allOk ? "ac" : "try";
        save();
        keepVisible(q.id, allOk ? "已通过" : "已记录");
        renderList();
        if (live()) {
          $("#resSummary").innerHTML = allOk
            ? `<span style="color:var(--ok)">通过</span> · ${pass}/${preset.length} 测试点`
            : out.timedOut
              ? `<span style="color:var(--bad)">运行超时</span> · ${pass}/${preset.length} 测试点（测试点 ${out.timedOutIndex + 1} 超时）`
              : `<span style="color:var(--bad)">未通过</span> · ${pass}/${preset.length} 测试点`;
          setResult(html);
          markMeta();
        }
      } catch (err) {
        if (live()) {
          if (String(err && err.message) === "TIMEOUT") {
            $("#resSummary").innerHTML = `<span style="color:var(--bad)">运行超时</span>`;
            setResult('<div class="empty" style="color:var(--bad)">运行超时，可能是死循环。运行环境已重启，请检查循环终止条件后重试。</div>');
          } else {
            $("#resSummary").innerHTML = `<span style="color:var(--bad)">运行失败</span>`;
            setResult(`<div class="empty" style="color:var(--bad)">${esc(String(err.message || err))}</div>`);
          }
        }
        if (ST.status[q.id] !== "ac") ST.status[q.id] = "try";
        save(); renderList();
      } finally {
        judging = false;
        $("#btnRun").disabled = false;
        $("#btnAI").disabled = false;
        $("#runState").textContent = "";
      }
      return;
    }
    const hasSample = q.hasSample;
    const variants = hasSample ? genVariants(q.sampleIn, 6, q) : [];
    const canDiff = hasSample && variants.length > 0 && !!q.answer && q.refOk !== false;

    $("#btnRun").disabled = true;
    $("#btnAI").disabled = true;
    $("#runState").textContent = "运行中…";
    setResult('<div class="empty">正在运行…</div>');

    const inputs = (hasSample ? [q.sampleIn] : [""]).concat(canDiff ? variants : []);
    const budget = 6000 + inputs.length * 1500;

    try {
      const outUser = await runOnce(code, inputs, budget);
      let outRef = null;
      if (canDiff) {
        try { outRef = await runOnce(q.answer, variants, 8000); } catch (e) { outRef = null; }
      }

      let html = "";
      let sampleOk = false;
      if (hasSample) {
        const r0 = outUser.results[0];
        const s = sameOut(r0.out, q.sampleOut, q, true);
        sampleOk = s.ok;
        let extra = "";
        if (!s.ok) {
          extra = `<div><span class="lbl">期望：</span><span class="exp">${esc(q.sampleOut)}</span></div>
                   <div><span class="lbl">实际：</span><span class="got">${esc(r0.out) || "（无输出）"}</span></div>`;
        }
        if (r0.exc) extra += `<div style="margin-top:6px;color:#fca5a5">${esc(r0.exc)}</div>`;
        html += caseHtml("样例 1", s.ok, s.why, extra);
      } else {
        const r0 = outUser.results[0];
        html += caseHtml("运行", !r0.exc, r0.exc ? "运行出错" : "本题无样例，仅展示输出",
          `<div><span class="lbl">输出：</span><span class="exp">${esc(r0.out) || "（无输出）"}</span></div>` +
          (r0.exc ? `<div style="margin-top:6px;color:#fca5a5">${esc(r0.exc)}</div>` : ""));
      }

      let diffTotal = 0, diffPass = 0, skipped = 0, aiInvalid = 0;
      let diffFails = [];
      if (canDiff) {
        html += `<div class="sect">差分测试：用 ${variants.length} 组随机输入，把你的输出和参考答案比（输入是自动生成的，可能越出题目范围）</div>`;
        for (let i = 0; i < variants.length; i++) {
          const ref = outRef ? outRef.results[i] : null;
          const got = outUser.results[i + 1] || { out: "", exc: "" };
          if (!ref || ref.exc || !String(ref.out || "").trim()) { skipped++; continue; }
          diffTotal++;
          const s = sameOut(got.out, ref.out, q, false);
          if (s.ok) { diffPass++; continue; }
          diffFails.push({ i, ref, got, why: s.why });
        }

        for (const f of diffFails) {
          const got = f.got;
          html += caseHtml(`测试点 ${f.i + 1}`, false, f.why,
            `<div><span class="lbl">输入：</span><span class="exp">${esc(variants[f.i].replace(/\n/g, " ⏎ "))}</span></div>
             <div><span class="lbl">参考输出：</span><span class="exp">${esc(f.ref.out)}</span></div>
             <div><span class="lbl">你的输出：</span><span class="got">${esc(got.out) || (got.exc ? "（异常）" : "（无输出）")}</span></div>
             <div style="margin-top:6px;color:var(--warn)">⚠️ 这组输入是自动生成的；若它不符合题目给定的取值范围，请以样例和 AI 评审为准。</div>` +
            (got.exc ? `<div style="margin-top:6px;color:#fca5a5">${esc(got.exc)}</div>` : ""));
        }
        if (diffTotal && diffPass === diffTotal)
          html += caseHtml(`差分 ${diffPass}/${diffTotal}`, true, "随机输入下与参考答案完全一致", "");
        if (aiInvalid) html += `<div class="empty">AI 判定其中 ${aiInvalid} 组随机输入**不符合题目要求**（比如开关位只允许 0/1），已忽略，不算你错。</div>`;
        if (skipped) html += `<div class="empty">另有 ${skipped} 组随机输入参考答案自己也算不出来（多是不满足题目约束），已跳过。</div>`;
      } else if (hasSample) {
        html += `<div class="empty">${q.refOk === false ? "参考答案本身与样例不符，已跳过差分测试。" : "这题没有可用的参考答案，只能验样例。"}</div>`;
      }
      const allOk = hasSample && sampleOk && (diffTotal === 0 || diffPass === diffTotal);
      ST.status[q.id] = allOk ? "ac" : (hasSample ? "try" : (ST.status[q.id] || "try"));
      save();
      keepVisible(q.id, allOk ? "已通过" : "已记录");
      renderList();

      if (live()) {
        if (allOk) {
          $("#resSummary").innerHTML = `<span style="color:var(--ok)">通过</span>` +
            (diffTotal ? ` · 样例 + 差分 ${diffPass}/${diffTotal}` : " · 样例");
        } else if (hasSample) {
          $("#resSummary").innerHTML = `<span style="color:var(--bad)">未通过</span>` +
            (diffTotal ? ` · 差分 ${diffPass}/${diffTotal}` : " · 样例");
        } else {
          $("#resSummary").textContent = "已运行（无样例）";
        }
        setResult(html);
        markMeta();
        verifyDiffInBackground(q, diffFails, variants, sampleOk, diffPass, diffTotal);
      }
    } catch (err) {
      if (live()) {
        if (String(err.message) === "TIMEOUT") {
          $("#resSummary").innerHTML = `<span style="color:var(--bad)">超时</span>`;
          setResult('<div class="empty" style="color:var(--bad)">运行超时，可能是死循环。运行环境已重启，请修改代码后重试。</div>');
        } else {
          $("#resSummary").innerHTML = `<span style="color:var(--bad)">运行失败</span>`;
          setResult(`<div class="empty" style="color:var(--bad)">${esc(String(err.message || err))}</div>`);
        }
      }
      if (ST.status[q.id] !== "ac") ST.status[q.id] = "try";
      save();
      renderList();
    } finally {
      judging = false;
      $("#btnRun").disabled = false;
      $("#btnAI").disabled = false;
      $("#runState").textContent = "";
    }
  }
  /** 判完先出结果，再后台让 AI 复核失败用例的输入是否合法；不合法就补一条说明 */
  async function verifyDiffInBackground(q, fails, variants, sampleOk, diffPass, diffTotal) {
    if (!fails || !fails.length) return;
    if (!AI.local && !AI.key) return;
    let invalid = 0;
    for (const f of fails.slice(0, 3)) {
      const v = await aiCheckInput(q, variants[f.i]);
      if (v === false) invalid += 1;
    }
    if (!invalid || cur !== q) return;
    const note = el("div", "empty",
      `AI 复核：其中 ${invalid} 组随机输入不符合题目要求，已忽略，不该算你错。请以样例为准。`);
    $("#resultBody").appendChild(note);
    if (fails.length - invalid === 0 && sampleOk) {
      ST.status[q.id] = "ac";
      save();
      renderList();
      $("#resSummary").innerHTML = `<span style="color:var(--ok)">通过</span> · 样例（AI 剔除 ${invalid} 组不合法输入）`;
      markMeta();
    }
  }
  function markMeta() {
    const y = $("#doc").scrollTop;
    renderDoc();
    $("#doc").scrollTop = y;
  }

  // ---------------- AI 评审 ----------------
  function buildPrompt() {
    const p = [];
    p.push("你是严格的编程题评卷老师。判断学生的 Python 代码是否正确解决题目，不要客套。");
    p.push(`【题目】${cur.name}\n${cur.desc}`);
    if (cur.inputSpec) p.push(`【输入格式】${cur.inputSpec}`);
    if (cur.outputSpec) p.push(`【输出格式】${cur.outputSpec}`);
    if (cur.hasSample) p.push(`【样例输入】\n${cur.sampleIn}\n【样例输出】\n${cur.sampleOut}`);
    if (cur.answer) p.push(`【题库参考答案】（可能本身有误，仅供参考）\n${cur.answer}`);
    if (cur.explain) p.push(`【出题人解析】${cur.explain}`);
    p.push(`【学生代码】\n\`\`\`python\n${edValue()}\n\`\`\``);
    p.push(`只输出一个 JSON 对象，不要 markdown 代码块：
{"verdict":"pass|fail|unsure","score":0到100的整数,"summary":"一句话结论","bugs":["具体问题"],"improvements":["改进建议"],"tests":[{"input":"标准输入原文","expected":"该输入对应的正确输出原文","why":"这个测试点考什么"}]}
tests 给 2~3 个，必须符合题目输入格式，expected 必须精确（空格、换行都要对）；题目输入无法构造就给空数组。`);
    return p.join("\n\n");
  }

  const aiInputCache = new Map();
  /** 让 AI 判断“这组自动生成的输入是否合法”，只在差分对不上时才调用 */
  async function aiCheckInput(q, inputText) {
    if (!q || !inputText) return null;
    const key = q.id + "\u0000" + inputText;
    if (aiInputCache.has(key)) return aiInputCache.get(key);
    const prompt = [
      "判断下面这组输入数据是否符合这道编程题的输入要求（取值范围、字符集、行数、格式等）。",
      `【题目】${q.name}\n${q.desc}`,
      q.inputSpec ? `【输入格式】${q.inputSpec}` : "",
      q.hasSample ? `【样例输入】\n${q.sampleIn}` : "",
      `【待判断的输入】\n${inputText}`,
      '只输出 JSON：{"valid":true 或 false,"reason":"一句话理由"}。注意：题库样例本身可能不严谨，以题目文字描述为准。',
    ].filter(Boolean).join("\n\n");
    let verdict = null;
    try {
      const res = await aiPost({
        model: AI.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "你是严格的数据校验器，只输出 JSON。" },
          { role: "user", content: prompt },
        ],
      });
      if (res.ok) {
        const data = await res.json();
        let content = (data.choices && data.choices[0] && data.choices[0].message.content) || "";
        content = content.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
        let obj = null;
        try { obj = JSON.parse(content); } catch (e) { /* fallthrough */ }
        if (!obj) {
          const m = content.match(/\{[\s\S]*\}/);
          if (m) { try { obj = JSON.parse(m[0]); } catch (e2) { obj = null; } }
        }
        if (obj && typeof obj.valid === "boolean") verdict = obj.valid;
      }
    } catch (e) { verdict = null; }
    aiInputCache.set(key, verdict);
    return verdict;
  }
  function aiPost(payload) {
    const body = JSON.stringify(payload);
    return AI.local
      ? fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body })
      : fetch(AI.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + AI.key },
        body,
      });
  }
  async function aiReview() {
    if (!cur) return;
    if (!edValue().trim()) return toast("先写点代码吧");
    if (!AI.local && !AI.key) { openSettings(); return toast("先填 API Key"); }

    showTab("ai");
    $("#btnAI").disabled = true;
    $("#btnRun").disabled = true;
    $("#runState").textContent = "AI 评审中…";
    $("#aiBody").innerHTML = '<div class="empty">正在读题、看代码、想边界情况…（本机模型约 5~30 秒）</div>';

    const payload = {
      model: AI.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "你是严谨的编程题评卷老师，只输出 JSON。" },
        { role: "user", content: buildPrompt() },
      ],
    };
    const post = aiPost;

    try {
      let res = await post(payload);
      if (!res.ok && res.status === 400) {
        // 有的服务不支持 response_format，去掉再试一次
        const b2 = JSON.parse(JSON.stringify(payload));
        delete b2.response_format;
        res = await post(b2);
      }
      if (!res.ok) {
        const txt = await res.text();
        let m = txt;
        try { const j = JSON.parse(txt); m = (j.error && j.error.message) || txt; } catch (e) { /* keep */ }
        throw new Error(`HTTP ${res.status} · ${String(m).slice(0, 200)}`);
      }
      const data = await res.json();
      let content = (data.choices && data.choices[0] && data.choices[0].message.content) || "";
      content = content.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
      let obj = null;
      try { obj = JSON.parse(content); } catch (e) { /* fallthrough */ }
      if (!obj) {
        const m = content.match(/\{[\s\S]*\}/);
        if (m) { try { obj = JSON.parse(m[0]); } catch (e2) { obj = null; } }
      }
      if (!obj) throw new Error("模型返回的不是 JSON：" + content.slice(0, 160));
      if (data.model) obj._model = data.model;
      if (data.usage) obj._usage = data.usage;
      renderAI(obj);
    } catch (err) {
      const msg = String(err.message || err);
      const hint = /401|403/.test(msg) ? "Key 无效或没权限。"
        : /429/.test(msg) ? "请求太频繁或额度不足。"
          : /503/.test(msg) ? "本机服务器没找到 API Key，检查 ~/.dsh/.credentials.yaml。"
            : /Failed to fetch|NetworkError/i.test(msg) ? "网络不通。" : "";
      $("#aiBody").innerHTML = `<div class="case no"><div class="ch">✘ AI 评审失败</div>
        <div class="cb">${esc(msg)}${hint ? "<br><br>" + esc(hint) : ""}</div></div>`;
    } finally {
      $("#btnAI").disabled = false;
      $("#btnRun").disabled = false;
      $("#runState").textContent = "";
    }
  }
  function renderAI(obj) {
    const v = String(obj.verdict || "unsure");
    const ok = v === "pass";
    const label = ok ? "AI 判定：通过" : v === "fail" ? "AI 判定：不通过" : "AI 判定：不确定";
    let html = `<div class="ai-head ${ok ? "ok" : v === "fail" ? "no" : "mid"}">
      <b>${label}</b><span class="score">${obj.score != null ? esc(obj.score) + " 分" : ""}</span></div>`;
    if (obj.summary) html += `<div class="ai-sum">${esc(obj.summary)}</div>`;
    if (obj.bugs && obj.bugs.length)
      html += `<div class="ai-sec">问题</div><ul>${obj.bugs.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`;
    if (obj.improvements && obj.improvements.length)
      html += `<div class="ai-sec">建议</div><ul>${obj.improvements.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`;
    if (obj.tests && obj.tests.length) {
      html += `<div class="ai-sec">AI 提供的测试点</div><div id="aiTests">`;
      obj.tests.forEach((t, i) => {
        html += `<div class="case">
          <div class="ch">测试点 ${i + 1}${t.why ? " · " + esc(t.why) : ""}</div>
          <div class="cb"><div><span class="lbl">输入：</span><span class="exp">${esc(t.input)}</span></div>
          <div><span class="lbl">期望输出：</span><span class="exp">${esc(t.expected)}</span></div>
          <div class="res"></div></div></div>`;
      });
      html += `</div><button class="btn" id="btnRunAITests">▶ 用这些测试点跑我的代码</button>`;
    }
    const foot = [];
    if (obj._model) foot.push("模型 " + obj._model);
    if (obj._usage && obj._usage.total_tokens) foot.push(obj._usage.total_tokens + " tokens");
    if (foot.length) html += `<div class="ai-foot">${esc(foot.join(" · "))}</div>`;
    $("#aiBody").innerHTML = html;
    const btn = $("#btnRunAITests");
    if (btn) btn.onclick = () => runAITests(obj.tests, btn);
  }

  async function runAITests(tests, btn) {
    btn.disabled = true;
    btn.textContent = "运行中…";
    try {
      const r = await runOnce(edValue(), tests.map((t) => t.input), 6000 + tests.length * 1500);
      [...$("#aiTests").children].forEach((node, i) => {
        const t = tests[i], res = r.results[i] || { out: "", exc: "" };
        const s = sameOut(res.out, t.expected);
        node.querySelector(".res").innerHTML = s.ok
          ? `<span style="color:var(--ok)">✔ 通过${s.why ? "（" + esc(s.why) + "）" : ""}</span>`
          : `<span style="color:var(--bad)">✘ 不匹配</span>
             <div><span class="lbl">实际：</span><span class="got">${esc(res.out) || "（无输出）"}</span></div>` +
            (res.exc ? `<div style="color:#fca5a5">${esc(res.exc)}</div>` : "");
      });
    } catch (e) {
      toast(String(e.message) === "TIMEOUT" ? "运行超时" : "运行失败");
    } finally {
      btn.disabled = false;
      btn.textContent = "▶ 用这些测试点跑我的代码";
    }
  }

  // ---------------- 本机 AI 探测 ----------------
  async function initAI() {
    syncAIBadge();
    if (!IS_LOCAL_HOST) return;
    try {
      const r = await fetch("/api/ai/health", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (!j || !j.ok) return;
      AI.local = j;
      if (j.models && j.models.length) {
        const dl = $("#modelList");
        if (dl) dl.innerHTML = j.models.map((m) => `<option value="${m}">`).join("");
      }
      if (!AI.model || AI.model === "deepseek-chat") AI.model = j.model;
      $("#btnAI").title = "本机 " + j.model + " @ " + j.base;
      syncAIBadge();
    } catch (e) { /* 不是 server.py 起的，忽略 */ }
  }
  // ---------------- DeepSeek 对话 ----------------
  const CHAT_KEY = `${storagePrefix}.chat.v1`;
  let chatMsgs = [];
  try { chatMsgs = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]") || []; } catch (e) { chatMsgs = []; }
  let chatBusy = false;

  const chatSave = () => {
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(chatMsgs.slice(-40))); } catch (e) { /* ignore */ }
  };

  function chatFmt(text) {
    let s = esc(text || "");
    s = s.replace(/```([A-Za-z0-9_+-]*)\n([\s\S]*?)```/g,
      (m, lang, code) => `<pre class="chat-code">${code.replace(/\n$/, "")}</pre>`);
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    s = s.replace(/\n/g, "<br>");
    return s;
  }

  function chatRender() {
    const box = $("#chatBody");
    if (!box) return;
    if (!chatMsgs.length && !chatBusy) {
      box.innerHTML = '<div class="chat-tip">可以问：<br>· 这题的思路是什么？<br>· 我这段为什么输出不对？<br>· 怎么用 split 处理这一行输入？<br><br>勾上「带题目/带代码」后，它能看到你当前这道题和编辑器里的代码。</div>';
      return;
    }
    box.innerHTML = chatMsgs.map((m) => `
      <div class="msg ${m.role === "user" ? "me" : "ai"}">
        <div class="who">${m.role === "user" ? "我" : "DeepSeek"}</div>
        <div class="bubble">${chatFmt(m.content)}</div>
      </div>`).join("")
      + (chatBusy ? '<div class="msg ai"><div class="who">DeepSeek</div><div class="bubble typing">思考中…</div></div>' : "");
    box.scrollTop = box.scrollHeight;
  }

  function chatContext() {
    const parts = [];
    if ($("#chatCtxQ") && $("#chatCtxQ").checked && cur) {
      parts.push(`【当前题目】${cur.name}（#${cur.id}）\n${cur.desc}`);
      if (cur.hasSample) parts.push(`【样例输入】\n${cur.sampleIn}\n【样例输出】\n${cur.sampleOut}`);
    }
    const code = edValue().trim();
    if ($("#chatCtxCode") && $("#chatCtxCode").checked && code) {
      parts.push("【学生当前代码】\n```python\n" + code.slice(0, 3000) + "\n```");
    }
    return parts.join("\n\n");
  }

  async function chatSend() {
    const input = $("#chatInput");
    const text = (input.value || "").trim();
    if (!text || chatBusy) return;
    if (!AI.local && !AI.key) { openSettings(); return toast("先配置 AI"); }

    chatMsgs.push({ role: "user", content: text });
    input.value = "";
    chatBusy = true;
    chatSave();
    chatRender();

    const ctx = chatContext();
    const sys = "你是 Python 编程助教，面向正在刷题的学生。回答简短直接，给能跑的代码，不要客套和长篇大论。"
      + (ctx ? "\n\n" + ctx : "");
    const msgs = [{ role: "system", content: sys }]
      .concat(chatMsgs.slice(-12).map((m) => ({ role: m.role, content: m.content })));

    try {
      const res = await aiPost({ model: AI.model, temperature: 0.3, messages: msgs });
      if (!res.ok) {
        const txt = await res.text();
        let msg = txt;
        try { const j = JSON.parse(txt); msg = (j.error && j.error.message) || txt; } catch (e) { /* keep */ }
        throw new Error(`HTTP ${res.status} · ${String(msg).slice(0, 160)}`);
      }
      const data = await res.json();
      const answer = (data.choices && data.choices[0] && data.choices[0].message.content) || "（没有返回内容）";
      chatMsgs.push({ role: "assistant", content: answer.trim() });
      chatSave();
    } catch (err) {
      chatMsgs.push({ role: "assistant", content: "出错了：" + String(err.message || err) });
    } finally {
      chatBusy = false;
      chatRender();
    }
  }

  function chatOpen(show) {
    const p = $("#chat");
    if (!p) return;
    p.classList.toggle("show", show != null ? show : !p.classList.contains("show"));
    document.body.classList.toggle("chat-open", p.classList.contains("show"));
    if (p.classList.contains("show")) {
      chatRender();
      setTimeout(() => $("#chatInput").focus(), 60);
    }
  }

  $("#btnChat").onclick = () => chatOpen();
  $("#chatClose").onclick = () => chatOpen(false);
  $("#chatSend").onclick = chatSend;
  $("#chatClear").onclick = () => { chatMsgs = []; chatSave(); chatRender(); };
  $("#chatInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); chatSend(); }
  });
  // ---------------- Tab / 弹窗 ----------------
  function showTab(which) {
    const run = which === "run";
    $("#tabRun").classList.toggle("on", run);
    $("#tabAI").classList.toggle("on", !run);
    $("#resultBody").style.display = run ? "block" : "none";
    $("#aiBody").style.display = run ? "none" : "block";
    $("#resSummary").style.display = run ? "" : "none";
  }
  $("#tabRun").onclick = () => showTab("run");
  $("#tabAI").onclick = () => showTab("ai");

  function openSettings(msg) {
    const lb = $("#localBox");
    if (lb) {
      lb.innerHTML = AI.local
        ? `✅ 已连上本机 DeepSeek：<b>${esc(AI.local.model)}</b> @ ${esc(AI.local.base)}<br>Key 由本地服务器提供（${esc(AI.local.keySource || "")}），浏览器里不需要填。`
        : IS_LOCAL_HOST
          ? "💡 未检测到本机服务端预置 Key：可在下方直接填入 API Key 使用，或在项目目录放置 <b>apikey.txt</b> 后重启服务。"
          : `💡 <b>在线网页版</b>：全部 ${QS.length} 道题的评测与代码补全均在浏览器运行。<br>如需启用 AI 评审和助教，请填写 API Key。`;
    }
    $("#aiKey").value = AI.key || "";
    $("#aiUrl").value = AI.url;
    $("#aiModel").value = AI.model;
    $("#settings").classList.add("show");
    if (msg) toast(msg);
  }
  $("#btnSettings").onclick = () => openSettings();
  $("#aiCancel").onclick = () => $("#settings").classList.remove("show");
  $("#aiSave").onclick = () => {
    AI.key = $("#aiKey").value.trim();
    AI.url = $("#aiUrl").value.trim() || AI.url;
    AI.model = $("#aiModel").value.trim() || "deepseek-chat";
    localStorage.setItem(AI_KEY, JSON.stringify({ key: AI.key, url: AI.url, model: AI.model }));
    syncAIBadge();
    $("#settings").classList.remove("show");
    toast(AI.key ? "已保存，可以点「AI 评审」了" : "已清空 Key");
  };
  $("#settings").addEventListener("click", (e) => {
    if (e.target.id === "settings") $("#settings").classList.remove("show");
  });

  /** 题目状态一变，当前筛选（未做/有尝试/已通过）可能把它藏起来 —— 自动切回「全部」，避免“刚做完就找不到了” */
  function keepVisible(id, reason) {
    if (filter === "all") return;
    if (view().some((x) => x.id === id)) return;
    filter = "all";
    [...$("#filters").children].forEach((c) => c.classList.toggle("on", c.dataset.f === "all"));
    toast(reason + " · 列表已切回「全部」");
  }
  // ---------------- 选题 ----------------
  function select(id) {
    cur = QS.find((q) => q.id === id) || null;
    if (!cur) return;
    renderList();
    renderDoc();
    loadCode();
    $("#resSummary").textContent = "尚未运行";
    const runHint = window.TESTS?.[id]?.length
      ? "点击「运行评测」，查看各组测试点的结果。"
      : "点击「运行评测」，用题目样例和参考答案检查输出。";
    setResult(`<div class="empty">${runHint}</div>`);
    $("#aiBody").innerHTML = '<div class="empty">点「🤖 AI 评审」，让 AI 读题、看代码、判断对错并给出边界测试点。</div>';
    $("#btnFav").textContent = ST.fav[cur.id] ? "★ 已收藏" : "☆ 收藏";
    showTab("run");
    const node = document.querySelector(`.q[data-id="${id}"]`);
    if (node) node.scrollIntoView({ block: "nearest" });
  }

  function step(d) {
    const arr = view();
    if (!arr.length) return;
    let i = arr.findIndex((q) => cur && q.id === cur.id);
    i = (i < 0 ? 0 : i + d + arr.length) % arr.length;
    select(arr[i].id);
  }

  // ---------------- 事件 ----------------
  $("#filters").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    filter = b.dataset.f;
    [...$("#filters").children].forEach((c) => c.classList.toggle("on", c === b));
    renderList();
    const arr = view();
    if (arr.length && (!cur || !arr.some((q) => q.id === cur.id))) select(arr[0].id);
  });

  $("#list").addEventListener("click", (e) => {
    const row = e.target.closest(".q");
    if (row) select(+row.dataset.id);
  });

  $("#search").addEventListener("input", (e) => {
    keyword = e.target.value.trim();
    renderList();
  });

  $("#diffSel").addEventListener("change", (e) => {
    diffSel = +e.target.value;
    renderList();
    const arr = view();
    if (arr.length && (!cur || !arr.some((q) => q.id === cur.id))) select(arr[0].id);
  });

  $("#btnRun").onclick = judge;
  $("#btnAI").onclick = aiReview;
  $("#btnPrev").onclick = () => step(-1);
  $("#btnNext").onclick = () => step(1);
  $("#btnReset").onclick = () => {
    if (!cur) return;
    if (!confirm("清空本题你的代码（不影响其它题）？")) return;
    delete ST.code[cur.id];
    save();
    loadCode();
    toast("已重置");
  };
  $("#btnFav").onclick = () => {
    if (!cur) return;
    if (ST.fav[cur.id]) delete ST.fav[cur.id]; else ST.fav[cur.id] = 1;
    save();
    $("#btnFav").textContent = ST.fav[cur.id] ? "★ 已收藏" : "☆ 收藏";
    renderList();
  };

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); judge(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if ((e.ctrlKey || e.metaKey) && e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  });

  // ---------------- Monaco 编辑器 ----------------
  function registerMonacoCompletion() {
    const K = monaco.languages.CompletionItemKind;
    const R = monaco.languages.CompletionItemInsertTextRule;

    // ① 离开点号时的通用候选：变量 / 关键字 / 内置 / 模块 / 片段
    monaco.languages.registerCompletionItemProvider("python", {
      provideCompletionItems: (model, position) => {
        const lineText = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
        if (/\.\s*[A-Za-z0-9_]*$/.test(lineText)) return { suggestions: [] };
        const w = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
          startColumn: w.startColumn, endColumn: w.endColumn,
        };
        const out = [];
        const seen = new Set();
        const add = (label, kind, opts) => {
          if (seen.has(label)) return;
          seen.add(label);
          out.push(Object.assign({ label, kind, range }, opts));
        };
        collectVars(model.getValue()).forEach((v) => add(v, K.Variable, { sortText: "0" + v, insertText: v }));
        PY_KW.forEach((k) => add(k, K.Keyword, { sortText: "2" + k, insertText: k }));
        PY_BUILTIN.forEach((b) => add(b, K.Function, {
          sortText: "3" + b, insertText: b + "($0)", insertTextRules: R.InsertAsSnippet,
        }));
        Object.keys(PY_MODS).forEach((m) => add(m, K.Module, { sortText: "3" + m, insertText: m }));
        SNIPPETS.forEach((s) => add(s.label, K.Snippet, {
          sortText: "9" + s.label,
          insertText: s.snip || (s.insert + "$0"),
          insertTextRules: R.InsertAsSnippet,
          documentation: s.desc,
        }));
        return { suggestions: out };
      },
    });

    // ② 点号之后：交给 jedi 做类型推断，jedi 未就绪时回退静态方法补全
    monaco.languages.registerCompletionItemProvider("python", {
      triggerCharacters: [".", "_"],
      provideCompletionItems: async (model, position) => {
        const lineText = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
        if (!/\.\s*[A-Za-z0-9_]*$/.test(lineText)) return { suggestions: [] };
        const w = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
          startColumn: w.startColumn, endColumn: w.endColumn,
        };
        const res = await jediRequest(model.getValue(), position.lineNumber, position.column - 1);
        if (!res || !res.items || !res.items.length) {
          const beforeDot = lineText.slice(0, w.startColumn - 1);
          const recv = inferReceiver(beforeDot);
          if (recv === "num") return { suggestions: [] };
          const fallbacks = buildCandidates(w.word, recv);
          return {
            suggestions: fallbacks.map((it, idx) => ({
              label: it.label,
              kind: it.kind === "模块" ? K.Function : K.Method,
              range,
              sortText: String(idx).padStart(3, "0") + it.label,
              insertText: it.paren ? it.label + "($0)" : it.label,
              insertTextRules: it.paren ? R.InsertAsSnippet : undefined,
            })),
          };
        }
        const q = w.word.toLowerCase();
        const kindOf = {
          function: K.Function, method: K.Method, class: K.Class, module: K.Module,
          keyword: K.Keyword, statement: K.Variable, instance: K.Variable,
          param: K.Variable, property: K.Property, path: K.File,
        };
        const out = [];
        const seen = new Set();
        (res.items || []).forEach((it) => {
          if (it.name.indexOf("__") === 0 && q.indexOf("__") !== 0) return;
          if (seen.has(it.name)) return;
          seen.add(it.name);
          const k = kindOf[it.type] || K.Variable;
          const fn = k === K.Function || k === K.Method || k === K.Class;
          const fr = freqRank(it.name);
          out.push({
            label: it.name, kind: k, range,
            sortText: (fr < 99 ? "0" + String(fr).padStart(3, "0") : "8") + it.name,
            insertText: fn ? it.name + "($0)" : it.name,
            insertTextRules: fn ? R.InsertAsSnippet : undefined,
            detail: (it.desc || "").replace(/^def\s+/, "")
              .replace(new RegExp("^" + it.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*"), ""),
          });
        });
        return { suggestions: out };
      },
    });
  }

  function initMonaco() {
    if (!window.require) { console.warn("[monaco] loader 未加载，继续用 textarea"); return; }
    window.MonacoEnvironment = {
      getWorkerUrl: () => assetUrl("monaco/vs/base/worker/workerMain.js"),
    };
    require.config({ paths: { vs: assetUrl("monaco/vs") } });
    require(["vs/editor/editor.main"], () => {
      try {
        monaco.editor.defineTheme("obe", {
          base: "vs-dark",
          inherit: true,
          rules: [
            { token: "comment", foreground: "5b6f8d", fontStyle: "italic" },
            { token: "string", foreground: "a5d6a7" },
            { token: "number", foreground: "f0b27a" },
            { token: "keyword", foreground: "7fb3ff" },
            { token: "identifier", foreground: "e6edf7" },
          ],
          colors: {
            "editor.background": "#0a1020",
            "editor.lineHighlightBackground": "#101a2e",
            "editorLineNumber.foreground": "#3f5070",
            "editorLineNumber.activeForeground": "#8ea0bd",
            "editorCursor.foreground": "#38bdf8",
            "editor.selectionBackground": "#1d3a5c",
            "editorIndentGuide.background1": "#2b3f5e",
            "editorIndentGuide.activeBackground1": "#4d76ad",
            "editorBracketMatch.background": "#1d3a5c66",
            "editorBracketMatch.border": "#38bdf8",
            "editorSuggestWidget.background": "#111c30",
            "editorSuggestWidget.border": "#2a3a56",
            "editorSuggestWidget.selectedBackground": "#1d3a5c",
          },
        });
        mon = monaco.editor.create(document.getElementById("monacoHost"), {
          value: "",
          language: "python",
          theme: "obe",
          fontFamily: '"Cascadia Mono","JetBrains Mono",Consolas,monospace',
          fontSize: 13,
          lineHeight: 21,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          insertSpaces: true,
          detectIndentation: false,
          renderLineHighlight: "line",
          tabCompletion: "on",
          guides: { indentation: true, bracketPairs: true, highlightActiveIndentation: true },
          padding: { top: 10, bottom: 12 },
          wordBasedSuggestions: "off",
          suggestOnTriggerCharacters: true,
          quickSuggestions: { other: true, comments: false, strings: false },
          suggest: { showWords: false, preview: false },
          folding: true,
          glyphMargin: false,
          contextmenu: false,
          scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
        });
        mon.getModel().setEOL(0);   // 0 = LF
        document.body.classList.add("monaco-on");
        mon.onDidChangeModelContent(() => onCodeInput());
        mon.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => judge());
        registerMonacoCompletion();
        loadCode();
        console.log("[monaco] ready, version", monaco.editor.version || "");
      } catch (e) {
        console.warn("[monaco] 初始化失败，回退 textarea：", e);
        mon = null;
      }
    }, (err) => console.warn("[monaco] 加载失败，回退 textarea：", err));
  }
  // ---------------- 启动 ----------------
  function boot() {
    initAI();
    chatRender();
    renderList();
    if (QS.length) select(QS[0].id);
    initMonaco();
    if (location.protocol === "file:") {
      showBootError("当前是 file:// 直接打开，浏览器不允许加载本地 Python 运行时。请双击「启动刷题.bat」，用 http://127.0.0.1:7788 打开。");
      return;
    }
    spawn();
  }
  boot();
})();
