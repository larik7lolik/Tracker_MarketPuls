import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: true,
    /* Разрешаем Host от HTTPS-туннеля cloudflared (иначе Vite 6
       отдаёт 403 "Blocked request"). Только для dev-сервера. */
    allowedHosts: true,
    /* Прокси API → Express-сервер: работает и в браузере,
       и внутри Telegram (через HTTPS-туннель cloudflared). */
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
        },
      },
    },
  },
});
