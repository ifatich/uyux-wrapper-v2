import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// Copy only the demo assets used by the page, never the private source photos.
const demoAssets = [
  'assets/aot-hero.png', 'assets/avengers-hero.svg', 'assets/titan-sticker.webp',
  'assets/aot/anime-wordmark.svg', 'assets/aot/antique-frame.svg',
  'assets/aot/dummy-gathering.webp', 'assets/aot/dummy-scout.webp',
  'assets/aot/memories/team-01.webp', 'assets/aot/memories/team-02.webp',
  'assets/aot/memories/team-03.webp', 'assets/aot/memories/team-09.webp',
  'assets/aot/garrison.png', 'assets/aot/military-police.png',
  'assets/aot/season-one-divider.png', 'assets/aot/season-one-visual.jpg',
  'assets/aot/survey-corps-wall-maria-4k.webp', 'assets/aot/training-corps.png',
  'assets/aot/wall-city-landscape.png', 'assets/aot/wings-of-freedom.webp',
  'assets/nightclub/club-poster-bg.png', 'assets/nightclub/roles/designer.svg',
  'assets/nightclub/roles/researcher.svg', 'assets/nightclub/roles/illustrator.svg',
  'assets/nightclub/roles/engineer.svg'
]

export default defineConfig({
  plugins: [
    vue({ template: { transformAssetUrls: false } }),
    {
      name: 'copy-demo-assets',
      apply: 'build',
      closeBundle() {
        for (const asset of demoAssets) {
          const target = resolve('dist', asset)
          mkdirSync(dirname(target), { recursive: true })
          copyFileSync(resolve(asset), target)
        }
      }
    }
  ],
  build: { target: 'safari14' }
})
