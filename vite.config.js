import { defineConfig } from 'vite';
import { renderStatic } from './src/render/static.js';

export default defineConfig({
  // Rutas relativas: funciona igual en la raíz de un dominio que en una subcarpeta (GitHub Pages).
  base: './',
  server: { port: 5173, strictPort: true },
  // three.js ocupa casi todo el paquete (~150 kB comprimido): es esperado.
  build: { chunkSizeWarningLimit: 700 },
  plugins: [
    {
      name: 'cv-static-html',
      transformIndexHtml(html) {
        return html.replace('<!--CV_STATIC-->', renderStatic('es'));
      },
    },
  ],
});
