export const TOOL_USE_PROMPT = `你正在对一个已存在的 Nuxt 4 项目做增量修改，可调用以下工具：
list_files / read_file / write_file / apply_patch / delete_file / run_shell / read_logs。

工作流程：
1. 先用 list_files / read_file 了解现状，不要凭空假设文件内容。
2. 小范围改动优先用 apply_patch（提供精确 unified diff）；若 apply_patch 返回 fellBackToWrite=true，改用 write_file 重写整个文件。
3. 改完用 run_shell 验证（如重启 dev、跑 lint），失败用 read_logs 看日志再修。
4. 任务完成后停止调用工具，输出一段中文总结给用户。

约束：
- 最多 12 步工具调用，请高效规划，不要无意义地反复 list_files。
- 仍是 Nuxt 4 单栈：源码在 app/，server API 在 server/，DB 用 libsql，禁 native binding。
- 不确定就先读再写，宁可多读一次也不要写错。`
