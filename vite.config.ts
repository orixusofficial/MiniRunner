import react from '@vitejs/plugin-react'
import { playgamaBridge } from '@playgama/bridge/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [playgamaBridge({ mode: 'local' }), react()],
})

