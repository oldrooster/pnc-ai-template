import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only endpoint for the in-game editor (press E with ?debug): it saves a room's geometry
// (walk area, hotspot shapes, spots) back to src/game/rooms/<id>.geo.json. Nothing else can be written.
function editorSave(): Plugin {
  return {
    name: 'pnc-editor-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__editor/save-geo', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          try {
            const { room, geo } = JSON.parse(body);
            if (!/^[a-z0-9-]+$/.test(room)) throw new Error('bad room id');
            const file = path.resolve('src/game/rooms', `${room}.geo.json`);
            fs.writeFileSync(file, JSON.stringify(geo, null, 2) + '\n');
            res.end(JSON.stringify({ ok: true, file }));
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: String(e) }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './', // relative paths: the build works from any folder (nginx, itch.io, a sub-path)
  build: { chunkSizeWarningLimit: 2500 }, // Phaser alone is ~1.2 MB
  appType: 'mpa', // a missing asset is a real 404, so the engine can swap in a placeholder
  server: { host: true, port: 5173 },
  plugins: [editorSave()],
});
