# Workspace Cashflow MCP Server

Remote **Streamable HTTP** & **Stdio** MCP Server untuk mengakses seluruh fitur **HALDEN // Workspace Cashflow** langsung dari **ChatGPT** atau **Gemini**.

## Menjalankan Server

```bash
cd mcp-server
npm install
npm run build

# Mode Remote HTTP (untuk ChatGPT / Gemini)
npm run start:http
# Endpoint: http://localhost:8787/mcp
# Health check: http://localhost:8787/health

# Mode Stdio (untuk desktop MCP client)
npm run start:stdio
```

## Menghubungkan ke ChatGPT / Gemini
1. Deploy folder `mcp-server/` ke hosting Node.js (Railway / Render / Fly.io) atau expose lokal via Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:8787`).
2. Opsional: set env `MCP_API_KEY` untuk proteksi Bearer Token.
3. Di **ChatGPT (Settings → Connectors → Custom MCP)** atau **Gemini**, masukkan URL endpoint:
   `https://<domain-kamu>/mcp`
