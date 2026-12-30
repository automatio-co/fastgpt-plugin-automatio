import {
  createToolHandler,
  defineContentSchema,
  defineInputSchema,
  defineOutputSchema,
  defineSecretSchema,
  defineToolSet,
} from "@fastgpt-plugin/sdk-factory";
import { Automatio, type Task } from "automatio";
import z from "zod";

/** FastGPT stops a plugin call after 120 seconds, so a longer task is read later with `getTask`. */
const MAX_WAIT_SECONDS = 100;

const secretSchema = defineSecretSchema({
  apiKey: {
    type: z.string().min(1),
    title: { en: "Automatio API key", "zh-CN": "Automatio API 密钥" },
    description: {
      en: "Create one at automatio.ai/integrations. For tasks, switch on agent runs for the key.",
      "zh-CN": "在 automatio.ai/integrations 创建。执行任务需为密钥开启智能体权限。",
    },
    isSecret: true,
  },
});

const webAddress = z.url({ protocol: /^https?$/ });

const taskOutput = defineOutputSchema({
  taskId: {
    type: z.string(),
    title: { en: "Task ID", "zh-CN": "任务 ID" },
  },
  status: {
    type: z.string(),
    title: { en: "Status", "zh-CN": "状态" },
    description: {
      en: "running, awaiting_input, completed, failed or cancelled",
      "zh-CN": "running（运行中）、awaiting_input（等待回答）、completed（完成）、failed（失败）或 cancelled（已取消）",
    },
  },
  result: {
    type: z.string(),
    title: { en: "Result", "zh-CN": "结果" },
    description: {
      en: "The agent's answer. Empty while the task runs.",
      "zh-CN": "智能体的回答。任务运行时为空。",
    },
  },
  creditsSpent: {
    type: z.number(),
    title: { en: "Credits spent", "zh-CN": "消耗积分" },
  },
});

const asOutput = ({ id, status, result, creditsSpent }: Task) => ({
  taskId: id,
  status,
  result: result ?? "",
  creditsSpent,
});

const runTask = createToolHandler({
  inputSchema: defineInputSchema({
    goal: {
      type: z.string().trim().min(1),
      title: { en: "Goal", "zh-CN": "目标" },
      description: {
        en: "What the agent should find out or do, with everything it needs to know, because it does not see this conversation.",
        "zh-CN": "智能体要查明或完成的事情。它看不到当前对话，请写明所需的全部信息。",
      },
      isToolParam: true,
    },
    continueTaskId: {
      type: z.string().optional(),
      title: { en: "Continue task", "zh-CN": "继续任务" },
      description: {
        en: "Optional ID of an earlier task, to continue its conversation or answer its question.",
        "zh-CN": "可选，之前任务的 ID，用于继续该任务的对话或回答它的问题。",
      },
      isToolParam: true,
    },
    waitSeconds: {
      type: z.number().min(0).max(MAX_WAIT_SECONDS).default(MAX_WAIT_SECONDS),
      title: { en: "Wait (seconds)", "zh-CN": "等待时间（秒）" },
      description: {
        en: "How long to wait for the result, up to 100 seconds. A longer task keeps running; read it with Get task.",
        "zh-CN": "等待结果的时间，最多 100 秒。更长的任务会继续运行，可用“查询任务”读取结果。",
      },
      isToolParam: false,
    },
  }),
  outputSchema: taskOutput,
  secretSchema,
  handler: async ({ goal, continueTaskId, waitSeconds }, { secrets, signal }) => {
    const task = await new Automatio(secrets).runTask(
      { goal, ...(continueTaskId && { conversationId: continueTaskId }) },
      { maxWaitMs: waitSeconds * 1000, ...(signal && { signal }) },
    );
    return asOutput(task);
  },
});

const getTask = createToolHandler({
  inputSchema: defineInputSchema({
    taskId: {
      type: z.string().min(1),
      title: { en: "Task ID", "zh-CN": "任务 ID" },
      isToolParam: true,
    },
  }),
  outputSchema: taskOutput,
  secretSchema,
  handler: async ({ taskId }, { secrets, signal }) =>
    asOutput(await new Automatio(secrets).getTask(taskId, signal ? { signal } : {})),
});

const search = createToolHandler({
  inputSchema: defineInputSchema({
    query: {
      type: z.string().trim().min(1),
      title: { en: "Search query", "zh-CN": "搜索内容" },
      isToolParam: true,
    },
    country: {
      type: z.string().optional(),
      title: { en: "Country code", "zh-CN": "国家代码" },
      description: {
        en: "Optional two-letter country code for local results, such as de.",
        "zh-CN": "可选，两位国家代码，用于本地结果，例如 de。",
      },
      isToolParam: true,
    },
    language: {
      type: z.string().optional(),
      title: { en: "Language code", "zh-CN": "语言代码" },
      description: {
        en: "Optional two-letter language code of the results, such as en or zh.",
        "zh-CN": "可选，结果的两位语言代码，例如 en 或 zh。",
      },
      isToolParam: true,
    },
  }),
  outputSchema: defineOutputSchema({
    results: {
      type: z.array(
        z.object({
          title: z.string(),
          url: z.string(),
          description: z.string().optional(),
          date: z.string().optional(),
        }),
      ),
      title: { en: "Search results", "zh-CN": "搜索结果" },
      description: {
        en: "Title, URL, short preview and date of each page.",
        "zh-CN": "每个页面的标题、链接、摘要和日期。",
      },
    },
  }),
  secretSchema,
  handler: async ({ query, country, language }, { secrets, signal }) => ({
    results: await new Automatio(secrets).search(
      { query, ...(country && { country }), ...(language && { language }) },
      signal ? { signal } : {},
    ),
  }),
});

const readPage = createToolHandler({
  inputSchema: defineInputSchema({
    url: {
      type: webAddress,
      title: { en: "Page URL", "zh-CN": "页面链接" },
      isToolParam: true,
    },
  }),
  outputSchema: defineOutputSchema({
    title: { type: z.string(), title: { en: "Title", "zh-CN": "标题" } },
    content: {
      type: z.string(),
      title: { en: "Content", "zh-CN": "正文" },
      description: {
        en: "The main content of the page as Markdown.",
        "zh-CN": "页面的主要内容，Markdown 格式。",
      },
    },
  }),
  secretSchema,
  handler: async ({ url }, { secrets, signal }) => {
    const page = await new Automatio(secrets).readPage(url, signal ? { signal } : {});
    return { title: page.title ?? "", content: page.content };
  },
});

const screenshot = createToolHandler({
  inputSchema: defineInputSchema({
    url: {
      type: webAddress,
      title: { en: "Page URL", "zh-CN": "页面链接" },
      isToolParam: true,
    },
    device: {
      type: z.enum(["desktop", "tablet", "mobile"]).optional(),
      title: { en: "Device", "zh-CN": "设备" },
      description: { en: "Defaults to desktop.", "zh-CN": "默认 desktop（桌面）。" },
      isToolParam: true,
    },
    fullPage: {
      type: z.boolean().optional(),
      title: { en: "Full page", "zh-CN": "整页" },
      description: {
        en: "The whole page and not only the first screen.",
        "zh-CN": "截取整个页面，而不只是首屏。",
      },
      isToolParam: true,
    },
  }),
  outputSchema: defineOutputSchema({
    screenshotUrl: {
      type: defineContentSchema(z.string()),
      title: { en: "Screenshot", "zh-CN": "截图" },
      description: {
        en: "Link to the picture. A model that reads images gets the picture too.",
        "zh-CN": "图片链接。支持图片的模型也会收到图片本身。",
      },
    },
  }),
  secretSchema,
  handler: async ({ url, device, fullPage }, { secrets, signal }) => {
    const { screenshotUrl } = await new Automatio(secrets).screenshot(
      { url, ...(device && { device }), ...(fullPage && { fullPage }) },
      signal ? { signal } : {},
    );
    return {
      screenshotUrl: {
        value: screenshotUrl,
        images: [{ type: "image_url" as const, image_url: { url: screenshotUrl } }],
      },
    };
  },
});

export default defineToolSet({
  manifest: {
    pluginId: "automatio",
    version: "0.1.0",
    name: { en: "Automatio", "zh-CN": "Automatio" },
    description: {
      en: "Give a task to an AI agent that searches and reads the web and writes the answer, or search, read a page and take a screenshot directly.",
      "zh-CN": "把任务交给 AI 智能体，由它搜索并阅读网页后写出回答；也可以直接搜索网页、读取页面和截图。",
    },
    versionDescription: { en: "First version", "zh-CN": "首个版本" },
    tags: ["search"],
    author: "Automatio",
    repoUrl: "https://github.com/automatio-co/fastgpt-plugin-automatio",
    permission: [],
  },
  secretSchema,
  children: [
    {
      id: "runTask",
      name: { en: "Run a task", "zh-CN": "执行任务" },
      description: {
        en: "Give a goal to a separate AI agent that searches and reads the web on its own and writes the answer.",
        "zh-CN": "把目标交给独立的 AI 智能体，由它自行搜索、阅读网页并写出回答。",
      },
      handler: runTask,
    },
    {
      id: "getTask",
      name: { en: "Get task", "zh-CN": "查询任务" },
      description: {
        en: "Read the status and result of a task that was still running.",
        "zh-CN": "读取仍在运行的任务的状态和结果。",
      },
      handler: getTask,
    },
    {
      id: "search",
      name: { en: "Search the web", "zh-CN": "搜索网页" },
      description: {
        en: "Search the web and get the title, URL and a short preview of each page.",
        "zh-CN": "搜索网页，返回每个页面的标题、链接和摘要。",
      },
      handler: search,
    },
    {
      id: "readPage",
      name: { en: "Read a page", "zh-CN": "读取页面" },
      description: {
        en: "Read one web page as Markdown.",
        "zh-CN": "以 Markdown 格式读取一个网页。",
      },
      handler: readPage,
    },
    {
      id: "screenshot",
      name: { en: "Take a screenshot", "zh-CN": "网页截图" },
      description: {
        en: "Take a picture of a web page.",
        "zh-CN": "为网页截图。",
      },
      handler: screenshot,
    },
  ],
});
