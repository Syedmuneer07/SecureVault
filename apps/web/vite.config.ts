import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const fields = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID']
const required = ['VITE_API_BASE_URL', ...fields.map(name => 'VITE_FIREBASE_' + name)]

export default defineConfig({
  envPrefix: ['VITE_FIREBASE_', 'VITE_API_BASE_URL'],
  plugins: [react(), {
    name: 'public-environment-only',
    configResolved({ env, command, root }) {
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
      if (process.env.VERCEL_ENV === 'production' || process.env.SECUREVAULT_RELEASE === '1') {
        const config = JSON.parse(readFileSync(root + '/vercel.json', 'utf8'))
        const headers = config.headers.flatMap((rule: { headers: unknown[] }) => rule.headers)
        const csp = headers.find((h: { value: string }) => h.value.includes('connect-src'))?.value ?? ''
        const origins = csp.match(/connect-src ([^;]+)/)?.[1].split(' ') ?? []
        if (url.protocol !== 'https:' || !origins.includes(url.origin) || csp.includes('.invalid') ||
            !origins.some((s: string) => /^https:\/\/[a-z0-9-]+\.[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(s)) ||
            required.some(key => env[key].includes('.invalid') || env[key].startsWith('demo-'))) {
          throw new Error('Replace deployment placeholders and align API and R2 origins with vercel.json')
        }
      }
    },
  }],
})
