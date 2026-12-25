# ThermoSafe MBG

Di dapur yang kami wawancarai, makan siang MBG mulai dimasak jam 3-4 pagi dan mobil pertama baru berangkat jam 7. BGN memberi batas [4 jam sejak matang](https://nasional.kompas.com/read/2026/08/11/11480071/bgn-terapkan-rules-of-4-hours-mbg-harus-dimakan-maksimal-4-jam-usai-matang), tapi suhu selama di jalan belum dicatat terus-menerus.

Makanya kami bikin dua alat. Satu ditusukkan ke makanan sebelum dikemas, satu lagi ikut di dalam box sampai sekolah. Repo ini berisi website untuk mengenalkan keduanya.

[![Cuplikan animasi: makanan ditusuk termometer, enam ompreng masuk box, lalu box diterima guru](docs/preview.webp)](https://thermosafe-mbg.vercel.app/thermosafe.mp4)

Klik gambarnya untuk menonton [video lengkap](https://thermosafe-mbg.vercel.app/thermosafe.mp4), 45 detik dan ada suaranya.

## Alatnya

### Termometer tusuk, dipakai di dapur

![Termometer tusuk menancap di nasi, layarnya menunjukkan suhu](docs/tusuk.jpg)

Tusuk ke tengah makanan, tunggu angkanya diam. Kalau belum 75 °C, masak lagi. Sensornya ada di ujung besi, jadi yang terbaca suhu bagian dalam. Alat ini juga menghitung jam batas makannya, dan hitungan itu tetap benar walau alatnya sempat mati.

### Box pemantau, ikut di mobil

![Enam ompreng masuk ke box pemantau](docs/box.jpg)

Muat enam ompreng. Empat sensor di lantai box membaca suhu dari bawah, jadi omprengnya tidak perlu dibuka atau dilubangi. Yang dipakai selalu angka paling dingin, dicatat tiap menit, dan tidak butuh internet.

Sampai di sekolah, guru tinggal lihat lampunya:

| Lampu | Artinya | Kapan menyala |
|---|---|---|
| Hijau | Bagikan | 60 °C ke atas dan belum 3,5 jam sejak matang |
| Kuning | Bagikan duluan | 55 sampai 60 °C, atau sudah lewat 3,5 jam |
| Merah | Jangan dibagikan | Di bawah 55 °C, atau sudah 4 jam |

![Guru menunjuk lampu hijau di box yang baru diterima](docs/lampu.jpg)

## Websitenya

Setelah animasi selesai, alatnya bisa kamu putar dan bongkar sendiri. Geser suhu atau waktunya, nanti layar dan lampu di model 3D ikut berubah. Di HP juga bisa.

<p>
  <img src="docs/bongkar.jpg" height="380" alt="Box dalam keadaan terbongkar, tiap bagian diberi nomor">
  <img src="docs/hp.jpg" height="380" alt="Halaman yang sama di layar HP">
</p>

Suaranya kadang baru keluar setelah layar disentuh, karena browser memang menahannya dulu.

## Menjalankan di laptop sendiri

Butuh Node 22 atau lebih baru.

```
npm install
npm run dev
```

Kalau mau dipasang di hosting, jalankan `npm run build` lalu unggah isi folder `dist/`. Hosting statis biasa sudah cukup, termasuk di subfolder.

Lagi demo di stan dan tidak mau menunggu animasinya? Tambahkan `?langsung` di belakang alamatnya.

## Mau ubah sesuatu?

| Yang diubah | Tempatnya |
|---|---|
| Teks halaman | `index.html` |
| Penjelasan tiap bagian alat | `src/parts.js` |
| Batas suhu dan waktu | `src/status.js` |
| Urutan animasi dan teksnya | `src/three/intro.js` |
| Adegan serah terima di sekolah | `src/three/handover.js` |
| Mobil, jalan, dan sekolah | `src/three/journey.js` |
| Bunyi dan jadwalnya | `src/sound/` |
| Panel, tombol, dan nomor bagian | `src/ui/` |
| Model 3D | `public/models/` |

Batas suhu dan waktu harus sama dengan yang ada di firmware. Kalau salah satunya diganti, ganti juga yang lain, lalu jalankan `npm test`.

## Tim

Amalya, Febbi, Akbar, Andrian, Raja, dan Reynaldi. Universitas Ahmad Dahlan bersama SPPG Gunungpring.
