import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const fields = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID']
const required = ['VITE_API_BASE_URL', ...fields.map(name => 'VITE_FIREBASE_' + name)]
const release = process.env.RENDER === 'true' || process.env.SECUREVAULT_RELEASE === '1'
const policy = readFileSync(new URL('./render-csp.txt', import.meta.url), 'utf8').trim()

export default defineConfig({
  envPrefix: ['VITE_FIREBASE_', 'VITE_API_BASE_URL'],
  plugins: [react(), {
    name: 'public-environment-only',
    configResolved({ env, command }) {
      // Older local configurations may still include the unused measurement ID.
      delete env.VITE_FIREBASE_MEASUREMENT_ID
      if (Object.keys(env).some(key => key.startsWith('VITE_') && !required.includes(key))) {
        throw new Error('Unexpected public environment variable')
      }
      if (command !== 'build') return
      if (required.some(key => !env[key]?.trim() || /PRIVATE KEY|mongodb(?:\+srv)?:\/\//i.test(env[key]))) {
        throw new Error('Check public configuration against apps/web/.env.example')
      }
      const url = URL.parse(env.VITE_API_BASE_URL)
      if (!url || url.origin + '/api/v1' !== env.VITE_API_BASE_URL ||
          (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)))) {
        throw new Error('Use the HTTPS API origin plus /api/v1 or local development API')
      }
      if (release) {
        if (!policy.includes("frame-src blob: https://" + env.VITE_FIREBASE_AUTH_DOMAIN + ";")) {
          throw new Error("Align the Firebase auth domain with the production popup frame policy")
        }
        const origins = policy.match(/connect-src ([^;]+)/)?.[1].split(' ') ?? []
        if (url.protocol !== 'https:' || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/.test(url.host) ||
            url.hostname === process.env.RENDER_EXTERNAL_HOSTNAME ||
            origins.length !== 5 || origins[3] !== url.origin || policy.includes('.invalid') ||
            !/^https:\/\/[a-z0-9-]+\.[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(origins[4]) ||
            required.some(key => env[key].includes('.invalid') || env[key].startsWith('demo-'))) {
          throw new Error('Replace placeholders and align Render API and R2 origins in render-csp.txt and render.yaml')
        }
      }
    },
    // Also protect fallback URLs outside the known SPA routes. Frame denial is an HTTP header.
    transformIndexHtml(html) {
      if (!release) return html
      const content = policy.replace("frame-ancestors 'none'; ", '')
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${content}">`)
    },
  }],
})
