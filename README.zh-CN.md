# Automatio

把任务交给 AI 智能体，由它自行搜索、阅读网页并写出回答；也可以直接搜索网页、读取页面和截图。

## API 密钥

在 [automatio.ai/integrations](https://automatio.ai/integrations?tab=api-keys) 创建密钥。执行任务需为密钥开启智能体权限。注册免费，附带 1,000 积分；每次调用都会消耗密钥所有者的积分（[价格](https://automatio.ai/pricing)）。

## 工具

| 工具 | 输入 | 输出 |
|---|---|---|
| 执行任务（`runTask`） | `goal`；可选 `continueTaskId`、`waitSeconds`（0 到 100，默认 100） | `taskId`、`status`、`result`、`creditsSpent` |
| 查询任务（`getTask`） | `taskId` | 同上 |
| 搜索网页（`search`） | `query`；可选 `country`、`language`，均为两位代码 | `results`，包含 `title`、`url`、`description`、`date` |
| 读取页面（`readPage`） | `url` | `title`，以及 Markdown 格式的 `content` |
| 网页截图（`screenshot`） | `url`；可选 `device`（`desktop`、`tablet`、`mobile`）、`fullPage` | `screenshotUrl`；支持图片的模型也会收到图片本身 |

**任务示例：** 2025 年德国市场排名前三的热泵厂商是哪些？请注明来源。

**任务可能需要几分钟，而 FastGPT 会在两分钟后停止插件调用。** 因此 `runTask` 最多等待 100 秒。如果此时 `status` 为 `running`，任务会继续运行，之后可用 `getTask` 和 `taskId` 读取结果。`awaiting_input` 表示智能体提出了问题：用 `continueTaskId` 再次调用 `runTask` 来回答。

输入的内容会发送到 automatio.ai，参见[隐私政策](https://automatio.ai/privacy)。
