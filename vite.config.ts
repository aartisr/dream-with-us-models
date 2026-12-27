import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const srcBundle = path.resolve(import.meta.dirname, 'src/data/aero_bundle.json');
          const distBundle = path.resolve(distDir, 'aero_bundle.json');
          if (fs.existsSync(distDir) && fs.existsSync(srcBundle) && !fs.existsSync(distBundle)) {
            fs.copyFileSync(srcBundle, distBundle);
          }
          const srcModels = path.resolve(import.meta.dirname, 'models');
          const distModels = path.resolve(distDir, 'models');
          if (fs.existsSync(distDir) && fs.existsSync(srcModels)) {
            fs.mkdirSync(distModels, {recursive: true});
            for (const entry of fs.readdirSync(srcModels)) {
              if (entry.endsWith('.vsp3')) {
                fs.copyFileSync(path.join(srcModels, entry), path.join(distModels, entry));
              }
            }
          }
        },
      },
      {
        name: 'serve-vsp3-models-dev',
        configureServer(server) {
          server.middlewares.use('/models', (req, res, next) => {
            const rawUrl = req.url?.split('?')[0] ?? '';
            let decodedUrl: string;
            try {
              decodedUrl = decodeURIComponent(rawUrl);
            } catch {
              res.statusCode = 400;
              res.end('Invalid URL encoding');
              return;
            }
            const safeName = path.basename(decodedUrl);
            if (!safeName.endsWith('.vsp3')) {
              return next();
            }
            const filePath = path.resolve(import.meta.dirname, 'models', safeName);
            if (!fs.existsSync(filePath)) {
              res.statusCode = 404;
              res.end(`Model not found: ${safeName}`);
              return;
            }
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            fs.createReadStream(filePath).pipe(res);
          });
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'three',
        '@tanstack/react-router',
        '@tanstack/react-query',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      emptyOutDir: true,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
