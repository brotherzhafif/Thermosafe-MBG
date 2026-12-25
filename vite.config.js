import { defineConfig } from 'vite';

// Path relatif supaya build bisa ditaruh di subfolder mana pun.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
