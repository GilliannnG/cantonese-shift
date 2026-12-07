# Cloudflare Workers 部署

Worker：`canto-shift-api`，入口 `cloudflare/worker.mjs`。
公开后端： https://canto-shift-api.readingroadmapdissertation.workers.dev
前端仍为 GitHub Pages： https://gilliannng.github.io/cantonese-shift/

SQLite Durable Object `CantoBudget` 统一保存香港自然日计数、每分钟请求记录和并发租约。所有 Worker 实例使用同一个对象，不依赖单实例内存计数。默认每天最多 30 次尝试、每分钟 5 次、同时 2 次；失败也计数。并发租约 35 秒后过期，避免服务异常后永久占用。存储异常时拒绝调用，不能保证精确费用上限。

## 密钥

实际值仅放在本机被忽略的 `.dev.vars` 或 Cloudflare Worker Secrets，不放在 `wrangler.jsonc`、`dist/` 或 GitHub。

```dotenv
DEEPSEEK_API_KEY="填写实际密钥"
CANTO_ACCESS_TOKEN="独立随机连接口令，至少24个字符"
```

用户完成密钥填写并同意上传后，在项目根目录执行：

```sh
python3 scripts/configure-cloudflare.py
```

脚本只把这两项通过标准输入提交给 `wrangler secret bulk`，不会显示值，也不会上传整个个人词库。前端只需要后端地址和连接口令，不接触 DeepSeek API Key。不要用 API Key 代替连接口令。

## 部署及验证

```sh
npx --yes wrangler@4.158.0 deploy --dry-run
npx --yes wrangler@4.158.0 deploy
node --test tests/*.test.*
```

`GET /health` 返回 `ready:true` 仅表示秘密及绑定齐全，不代表真实模型已经测试通过。须在用户授权配置后，再用一条非敏感测试需求验证实际模型响应和候选校验。

部署不会修改 Cloudflare 付费计划。资源用量仍按账号现有计划计算；DeepSeek 按实际模型调用计费。

参考官方文档：
- https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/
- https://developers.cloudflare.com/workers/configuration/secrets/
