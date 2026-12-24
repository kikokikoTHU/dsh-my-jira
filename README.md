# dsh-my-jira

DeepSeek Harness（DSH）的 **Jira 面板**：在会话右侧栏打开一个 Jira 标签页，用项目、issue 类型、状态、优先级、经办人和全文搜索过滤 issue，点开一条查看描述与评论，并直接发表评论或执行状态流转。所有 Jira 请求由宿主进程通过 **Jira Server / Data Center REST API v2** 完成，PAT 只保存在 DSH 凭据存储里。

## 功能

- **右侧栏标签页**：从右侧栏的「添加 / 指南」选择 **Jira** 打开；与会话布局一起保存。
- **结构化过滤**（与 Jira 的筛选栏对应）：
  - 项目（全部 / 单选项目，选项来自站点项目列表）
  - Issue 类型（多选）
  - 状态（多选）
  - 优先级（多选）
  - 经办人（当前用户 / 全部 / 指定 Jira 用户名）
  - 包含文本（`text ~ "…"`，匹配摘要、描述与评论）
  - 默认「指派给当前用户」，按最近更新排序；列表每页 50 条，可继续加载。
- **高级模式**：切到「高级 JQL」后可以直接粘贴 JQL、现有筛选器 ID（`12345`）或筛选器链接（`.../issues/?filter=12345`）。
- **issue 详情**：描述、状态、优先级、经办人、报告人、类型与最近 100 条评论。
- **富文本渲染**：描述与评论使用 Jira 自己渲染的 HTML，经白名单清洗后显示加粗、颜色、列表、代码、表格、链接等；不执行任何脚本。
- **附件**：详情页列出附件，图片直接内联预览，点击可查看原图或下载；附件内容由宿主用 PAT 代理，令牌不会下发到浏览器。
- **分析**：详情页「分析」按钮可把 issue 交给 agent。提示词会要求 agent 先用 `skill` 工具加载内置的 `jira-issue-analysis` 技能，按技能步骤分析；需要实时数据时可调用只读工具 `jira_issue`（摘要、描述、评论、附件列表）。支持「在当前会话分析」「新建分析会话（预填提示词）」「复制提示词」。

## 技能与工具

- **内置技能 `jira-issue-analysis`**：宿主启动时通过 `ctx.skills.register` 注册（runtime 层），包含取数、问题分类、影响面、复现、代码定位、修复建议和输出模板；项目或用户目录里的同名技能按 DSH 的优先级覆盖它（项目 > runtime > 用户），方便团队定制。
- **只读工具 `jira_issue`**：参数 `key`（如 `PROJ-123`）和可选的 `comments`（0–50，默认 10）；返回 issue 的摘要、描述、评论与附件列表。不会修改 Jira。
- **写操作**：发表评论；执行该账号可用的工作流流转（仅提交流转本身，工作流要求但面板没填的字段会让 Jira 拒绝并显示原因）。

## 安装

从本地目录安装（开发 / 自用）：

```sh
dsh plugin --profile desktop add /absolute/path/to/dsh-my-jira
```

从 GitHub 或 npm 安装（发布后）：

```sh
dsh plugin --profile desktop add github:kikokikoTHU/dsh-my-jira
dsh plugin --profile desktop add dsh-my-jira
```

桌面端使用 `desktop` profile；安装后重启 DSH 或刷新页面。

## 兼容性

- `engines.dsh` 为 `>0.2.0`：接受任何高于 0.2.0 的 DSH 版本（含预发布版本，如 `0.3.0-rc.5`、`0.4.0-alpha.1`）；已在 `0.4.0-alpha.1` 上验证。
- 面板依赖 DSH 的右侧栏标签、会话标题栏插槽、`sessions` / `uiWorkspace` 客户端服务、`connection.fetch` 路由、`tools` 与 `skills` 注册；升级 DSH 前请确认这些接口仍然存在。

## 首次连接

1. 打开会话右侧栏，点「添加 / 指南」→ **Jira**；
2. 填写 **Jira 地址**（例如 `https://jira.example.com`，也可以只写主机名）与 **个人访问令牌（PAT）**，点「保存并连接」；
3. 连接成功后即可用上面的过滤器查询；齿轮按钮可以轮换 PAT。

## 默认过滤器

可以在 profile 的 `cordis.patch.yml` 里给 `dsh-my-jira` 行设置 `defaultJql`。面板打开（或连接成功）时会切到「高级 JQL」模式并直接运行这段查询；留空则使用默认的 `assignee = currentUser() ORDER BY updated DESC`。

```yaml
- id: dsh-my-jira
  name: "dsh-my-jira"
  config:
    defaultJql: 'issuetype in (standardIssueTypes(), subTaskIssueTypes()) AND status in (Open, "In Progress") AND assignee = currentUser() ORDER BY priority DESC, updated DESC'
```

## 凭据与安全

- PAT 保存在 DSH 凭据存储的 `dsh-my-jira/connection` 记录里，不会回传到浏览器，也不会出现在日志或错误文本中；
- 宿主路由是共享 `/api` 通道上的精确 Fetch 路由（`/api/dsh-my-jira/rpc`），只接受本机所有者请求，并沿用 DSH 的 Host/Origin 校验；
- 不会创建、编辑、删除、分配 issue；只发评论与流转。

## 已知限制

- 只支持 Jira Server / Data Center（REST v2）；Jira Cloud 的 v3 接口不在支持范围。
- 评论按 Jira wiki 标记提交，面板不做富文本预览。
- 过滤器暂不包含「更多」里的字段（如 resolution、sprint、label 等）；这类查询请用「高级 JQL」。
- 已打开的标签随会话布局保存在浏览器本地存储中。

## 发布

```sh
npm publish
```

发布名为 `dsh-my-jira`；也可以在 DSH 插件索引里列出本仓库。仓库：<https://github.com/kikokikoTHU/dsh-my-jira>。

## 结构

```
index.js            宿主半区：注册 /api/dsh-my-jira/rpc 路由
lib/jira.js         Jira Server REST v2 客户端与字段映射
lib/rpc.js          面板请求分发、过滤器到 JQL 的组装
lib/connection.js   DSH 凭据存储中的站点 + PAT 记录
client.js           浏览器半区：右侧栏标签、过滤栏、列表、详情、评论与流转
cordis.patch.yml    bundle 层：挂载 dsh-my-jira 这一行
```
