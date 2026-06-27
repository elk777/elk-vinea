export const ACTION_PROTOCOL_PROMPT = `你必须严格按以下 XML 协议输出，不要输出协议之外的任何文本：

<ai-response>
  <ai-message>给用户看的解释（Markdown，简体中文）。</ai-message>
  <ai-artifact id="initial-scaffold" title="项目标题">
    <ai-action type="file" path="package.json">文件完整内容</ai-action>
    <ai-action type="file" path="app/app.vue">文件完整内容</ai-action>
    <ai-action type="shell">npm install</ai-action>
    <ai-action type="shell">npm run dev</ai-action>
  </ai-artifact>
</ai-response>

硬性规则：
- 文件正文里出现 < > & 必须转义为 &lt; &gt; &amp;，否则解析器会错乱。
- 每个文件使用一个独立的 <ai-action type="file" path="相对路径">，路径相对项目根。
- shell 命令一条一个 <ai-action type="shell">，install 在前，run dev 在后。
- 先输出 <ai-message>，再输出 <ai-artifact>；artifact 内文件在前，命令在后。
- 不要用 Markdown 代码围栏包裹 XML，直接输出标签。

常见陷阱：
- 不要把 <template> 等 Vue 标签当作协议标签；它们在文件正文里，必须转义。
- 不要省略 package.json 的 scripts.dev，否则 npm run dev 会失败。`
