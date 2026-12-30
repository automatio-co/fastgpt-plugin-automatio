# Automatio

Give a task to an AI agent that searches and reads the web on its own and writes the answer. Or search the web, read a page and take a screenshot directly.

## API key

Create a key at [automatio.ai/integrations](https://automatio.ai/integrations?tab=api-keys). For tasks, switch on agent runs for the key. An account is free to start, with 1,000 credits; every call spends credits of the key's owner ([prices](https://automatio.ai/pricing)).

## Tools

| Tool | Inputs | Outputs |
|---|---|---|
| Run a task (`runTask`) | `goal`; optional `continueTaskId`, `waitSeconds` (0 to 100, default 100) | `taskId`, `status`, `result`, `creditsSpent` |
| Get task (`getTask`) | `taskId` | the same |
| Search the web (`search`) | `query`; optional `country` and `language`, two letters each | `results` with `title`, `url`, `description`, `date` |
| Read a page (`readPage`) | `url` | `title`, `content` as Markdown |
| Take a screenshot (`screenshot`) | `url`; optional `device` (`desktop`, `tablet`, `mobile`), `fullPage` | `screenshotUrl`; a model that reads images gets the picture too |

**Example goal:** Which three heat pump makers led the German market in 2025? Name your sources.

**A task can take several minutes, and FastGPT stops a plugin call after two.** So `runTask` waits 100 seconds at most. If `status` is `running` then, the task goes on: read it later with `getTask` and the `taskId`. With `awaiting_input` the agent asked a question: answer it in a new `runTask` with `continueTaskId`.

What you enter is sent to automatio.ai; see the [privacy policy](https://automatio.ai/privacy).
