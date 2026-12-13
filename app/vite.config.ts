import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** 개발 서버에서도 /api/quote (Vercel 함수 api/quote.js) 를 그대로 쓴다 */
function quoteApi(): Plugin {
  return {
    name: 'quote-api',
    configureServer(server) {
      server.middlewares.use('/api/quote', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/quote.js')
        req.url = req.originalUrl ?? req.url
        await mod.default(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), quoteApi()],
  server: { port: 5173 },
})
