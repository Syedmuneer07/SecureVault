import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  envPrefix: ["VITE_FIREBASE_", "VITE_API_BASE_URL"],
  plugins: [react(), {
    name: "public-environment-only",
    configResolved({ env }) {
      const allowed = /^VITE_(API_BASE_URL|FIREBASE_(API_KEY|AUTH_DOMAIN|PROJECT_ID|STORAGE_BUCKET|MESSAGING_SENDER_ID|APP_ID|MEASUREMENT_ID))$/
      if (Object.keys(env).some(key => key.startsWith("VITE_") && !allowed.test(key))) {
        throw new Error("Unexpected public environment variable")
      }
    },
  }],
})
