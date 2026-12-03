# Python 在线刷题平台

纯前端在线 Python 编程刷题平台（基于 Monaco Editor + Pyodide Python 3.12 WebAssembly + Jedi 类型推断补全）。

- [OBE 56 题版](https://sarkstein-afk.github.io/python-practice/56/)使用《Python 程序开发》导出题库的 #387–#442，浏览器单独保存这套题的草稿、收藏和进度。
- **281 道 Python 编程题**，覆盖全部章节与 2241 个预置测试点，浏览器本地毫秒级编译判分，无需后端服务器。
- **VS Code 同内核编辑器（Monaco）** + **Jedi 静态类型推断代码补全**。
- **本地自动保存**：做题进度、代码草稿、收藏夹均保存在浏览器 `localStorage` 中。
- **可选 AI 评审与助教**：点击右上角 `⚙ AI 设置` 填入自己的 DeepSeek（或 OpenAI 兼容）API Key 即可使用。
