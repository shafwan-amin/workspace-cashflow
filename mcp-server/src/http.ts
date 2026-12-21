import http from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createCashflowMcpServer } from './server.js';

const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.MCP_API_KEY || '';

const httpServer = http.createServer(async (req, res) => {
  // CORS headers for remote clients (ChatGPT / Gemini)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'workspace-cashflow-mcp' }));
    return;
  }

  if (API_KEY) {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${API_KEY}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
  }

  if (req.url === '/mcp' || req.url?.startsWith('/mcp?')) {
    const server = createCashflowMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless mode for easy ChatGPT & Gemini remote MCP
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found. Use POST /mcp or GET /health' }));
});

httpServer.listen(PORT, () => {
  console.log(`Workspace Cashflow MCP Server (Streamable HTTP) listening on http://localhost:${PORT}/mcp`);
});
