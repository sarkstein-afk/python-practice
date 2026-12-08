import { loadPyodide } from "./pyodide/pyodide.mjs";

let py = null;
let jedi = false;
let jediError = "";

const BOOTSTRAP = String.raw`
import sys, io, traceback, builtins, json

def _pyrun(src, stdin_text):
    old_in, old_out, old_err = sys.stdin, sys.stdout, sys.stderr
    old_input = builtins.input
    stdin_norm = (stdin_text or "").replace("\r\n", "\n").replace("\r", "\n")
    stdin_buf = io.StringIO(stdin_norm)
    buf_out, buf_err = io.StringIO(), io.StringIO()

    def _input(prompt=""):
        line = stdin_buf.readline()
        if not line:
            raise EOFError("EOF when reading a line")
        return line.rstrip("\r\n")

    exc = ""
    try:
        sys.stdin, sys.stdout, sys.stderr = stdin_buf, buf_out, buf_err
        builtins.input = _input
        ns = {"__name__": "__main__", "__file__": "main.py"}
        exec(compile(src, "main.py", "exec"), ns)
    except SystemExit:
        pass
    except BaseException:
        exc = traceback.format_exc()
    finally:
        sys.stdin, sys.stdout, sys.stderr = old_in, old_out, old_err
        builtins.input = old_input

    return json.dumps({
        "out": buf_out.getvalue(),
        "err": buf_err.getvalue(),
        "exc": exc,
    }, ensure_ascii=False)
`;

const COMPLETE_PY = String.raw`
import json as _json

def row_ok(rows, line, column):
    return 0 <= line - 1 < len(rows) and 0 <= column - 1 < len(rows[line - 1])


def _jedi_complete(code, line, column):
    try:
        import jedi
        line, column = int(line), int(column)
        script = jedi.Script(code=code, path="main.py")
        comps = script.complete(line, column)
    except Exception as e:
        return _json.dumps({"items": [], "hint": "", "error": type(e).__name__ + ": " + str(e)})

    # 光标紧跟在点号后面时，顺手推出接收者的类型（str/list/dict/int…）
    hint = ""
    try:
        rows = code.splitlines()
        prev = rows[line - 1][column - 1] if row_ok(rows, line, column) else ""
        if prev == ".":
            inf = script.infer(line, column - 1)
            if inf:
                hint = inf[0].name
    except Exception:
        hint = ""
    out = []
    for c in comps[:120]:
        try:
            t = c.type
            desc = c.description or ""
            out.append({"name": c.name, "type": t, "desc": desc})
        except Exception:
            continue
    return _json.dumps({"items": out, "hint": hint, "error": ""}, ensure_ascii=False)
`;

async function bootJedi() {
  try {
    // 直接把 wheel 解到虚拟文件系统里，不依赖 micropip / 网络
    const base = new URL("./wheels/", self.location.href).href;
    const files = [
      ["parso-0.8.7-py2.py3-none-any.whl", "/tmp/parso.whl"],
      ["jedi-0.20.1-py2.py3-none-any.whl", "/tmp/jedi.whl"],
    ];
    py.FS.mkdirTree("/tmp");
    for (const [name, dest] of files) {
      const buf = await (await fetch(base + name)).arrayBuffer();
      py.FS.writeFile(dest, new Uint8Array(buf));
    }
    py.runPython(`
import zipfile, sys, os
os.makedirs("/pkgs", exist_ok=True)
for p in ["/tmp/parso.whl", "/tmp/jedi.whl"]:
    with zipfile.ZipFile(p) as z:
        z.extractall("/pkgs")
if "/pkgs" not in sys.path:
    sys.path.insert(0, "/pkgs")
import jedi
`);
    py.runPython(COMPLETE_PY);
    const probe = py.globals.get("_jedi_complete");
    const r = JSON.parse(probe("x = input()\nx.", 2, 2));
    probe.destroy?.();
    if (!r.items || !r.items.length) throw new Error("jedi 自检没有返回补全");
    jedi = true;
    jediError = "";
    console.log("[jedi] ok,", r.items.length, "项，例如", r.items.slice(0, 5).map((x) => x.name).join(","));
  } catch (err) {
    jedi = false;
    jediError = String((err && err.message) || err);
    console.warn("[jedi] 加载失败，回退静态补全：", jediError);
  }
}

async function boot() {
  const runtime = new URL("./pyodide/", self.location.href);
  py = await loadPyodide({
    indexURL: runtime.href,
    // Serve the standard library as a runtime asset to avoid ZIP download interception.
    stdLibURL: new URL("python_stdlib.bin", runtime).href,
    stdout: () => {},
    stderr: () => {},
  });
  py.runPython(BOOTSTRAP);
  // 先让判题可用，jedi 在后台装，装好再通知页面
  self.postMessage({ type: "ready", jedi: false, jediError: "" });
  await bootJedi();
  self.postMessage({ type: "jedi", jedi, jediError });
}

self.onmessage = async (e) => {
  const msg = e.data || {};

  if (msg.type === "init") {
    if (py) {
      self.postMessage({ type: "ready", jedi, jediError });
      if (jedi) self.postMessage({ type: "jedi", jedi, jediError });
      return;
    }
    try {
      await boot();
    } catch (err) {
      self.postMessage({ type: "error", message: String((err && err.message) || err) });
    }
    return;
  }

  if (msg.type === "complete") {
    if (!jedi || !py) {
      return self.postMessage({ type: "complete", id: msg.id, items: [], error: "no-jedi" });
    }
    let payload = { items: [], hint: "", error: "" };
    try {
      const fn = py.globals.get("_jedi_complete");
      payload = JSON.parse(fn(msg.code || "", msg.line || 1, msg.column || 0));
      fn.destroy?.();
    } catch (err) {
      payload = { items: [], hint: "", error: String((err && err.message) || err) };
    }
    self.postMessage({ type: "complete", id: msg.id, items: payload.items, hint: payload.hint || "", error: payload.error });
    return;
  }

  if (msg.type === "run") {
    if (!py) return self.postMessage({ type: "error", id: msg.id, message: "运行环境未就绪" });
    const t0 = performance.now();
    const stdins = msg.stdins || [""];
    const results = [];
    for (let i = 0; i < stdins.length; i++) {
      self.postMessage({ type: "case-start", id: msg.id, index: i });
      await new Promise((r) => setTimeout(r, 0));
      let payload = { out: "", err: "", exc: "" };
      try {
        const fn = py.globals.get("_pyrun");
        const raw = fn(msg.code || "", stdins[i]);
        payload = JSON.parse(raw);
        fn.destroy?.();
      } catch (err) {
        payload = { out: "", err: "", exc: String((err && err.message) || err) };
      }
      results.push(payload);
      self.postMessage({ type: "case-done", id: msg.id, index: i, result: payload });
    }
    self.postMessage({ type: "done", id: msg.id, results, ms: Math.round(performance.now() - t0) });
  }
};
