# DeepSeek 表达助手后端

当前状态：Cloudflare Workers 版本已部署，见 `cloudflare/README.md`。下面保留 Node 单实例部署说明。真实模型是否已配置、验证，需查看最新部署记录；GitHub Pages 本身只发布前端。

## 本地启动

要求 Node.js 22 或以上，无需安装依赖。在项目根目录执行：

```sh
cp server/.env.example server/.env
```

在本机编辑 `server/.env`：填入 `DEEPSEEK_API_KEY`；为 `CANTO_ACCESS_TOKEN` 设置一个独立的随机连接口令，至少 24 个字符。不要把 API Key 当作连接口令，不要提交 `.env`。然后运行：

```sh
node --env-file=server/.env server/server.mjs
```

默认监听 `127.0.0.1:8787`。网页「AI 连接设置」填写后端地址和连接口令；前端不接受或保存 DeepSeek API Key。口令只在当前页面内存中保留，除非用户主动选择记住。

`GET /health` 只报告配置是否齐全，不调用模型，也不验证余额或口令。`POST /api/translate` 才会验证口令并调用模型。

## 公网部署条件

选择支持 Node.js 22+ 的后端平台后，以同一条 Node 命令启动；通过平台的环境变量/秘密设置配置密钥、口令、允许的网页 Origin。启用平台 HTTPS，必要时配置 `HOST=0.0.0.0` 和平台指定的 `PORT`。

`CANTO_STATE_DIR` 必须是后端专用的可持久化目录，用来保存调用次数。默认每个香港自然日最多 30 次请求，每分钟最多 5 次，同时最多 2 次。失败也计入次数；这不是精确费用预算。计数器适用于单实例单进程，不能用于多副本部署；多实例需先改成共享原子计数存储。禁止在无持久化存储的多副本/无状态环境中直接宣称有全局额度保护。

后端仅接受配置的网页来源，并要求独立连接口令；CORS 本身不作为身份验证。密钥/口令缺失时，接口拒绝调用。日志只含请求编号、状态、耗时和 token 用量，不记录问题原文、译文或密钥。

默认模型 `deepseek-flash`；可用 `DEEPSEEK_MODEL` 调整。实现依据：
- https://api-docs.deepseek.com/
- https://api-docs.deepseek.com/guides/json_mode/

## 质量边界

JSON 校验、粤拼格式检查和字数/音节数检查不能证明粤语自然、字音正确或音频一致。所有结果始终待核对；音频是设备或 Sinji 合成音，不是真人审音。不会让模型用自评置信度充当认证。

## 验证

```sh
node --test tests/*.test.*
node evaluation/run.cjs
```

翻译单元测试使用 mock provider；`tests/ui-fixture-server.mjs` 是明确标记的本机界面夹具，不是真实 DeepSeek。真实模型连通性、响应质量、延迟及费用仍待配置后测试。
