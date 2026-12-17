# Bus Mantab — Game Bus Tol 3D di Browser

🌐 **Live Demo (Vercel):** https://bus-mantab-game.vercel.app  
🌐 **Live Demo (Netlify + Rekor Global):** https://bus-mantab-for-pc-laptop.netlify.app  
🌐 **Mirror (GitHub Pages):** https://abdulfattah105-ne.github.io/bus-mantab-game/

Game simulasi bus jalan tol berbasis **WebGL 3D** (tanpa library game, tanpa install) yang jalan langsung di browser PC/Laptop. Dibuat sebagai proyek eksperimen *vibe coding* (dibantu AI) untuk belajar grafis 3D di web.

## Fitur
- Jalur tol 2+2 dengan kendaraan lawan arah
- Lampu tembak, klakson Telolet Basuri, dan POV kabin supir
- Pilihan livery bus dan papan rekor (Hall of Fame)

## Teknologi
- **JavaScript (vanilla)** + **WebGL** (render 3D, model & tekstur prosedural dibuat lewat kode)
- **HTML & CSS** untuk menu dan HUD
- **Web Audio API** untuk suara mesin & klakson
- *(Opsional)* Netlify Functions + Netlify Blobs untuk rekor global (`netlify/functions/records.mts`)

## Catatan Rekor
Papan rekor global hanya aktif di versi Netlify. Di versi lain (misalnya Vercel atau dibuka langsung dari file), rekor otomatis disimpan lokal di browser.

## Jalankan Lokal
Buka `index.html` di browser, atau jalankan server statis apa saja, contoh:

```bash
npx serve .
```
