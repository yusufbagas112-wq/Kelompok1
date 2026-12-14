window.MATERILOOP_SEED = {
  activeCourseId: "if2120",
  courses: [
    {
      id: "if2120",
      code: "IF2120",
      name: "Sistem Basis Data",
      lecturer: "Dr. Hendra Wijaya",
      quickPrompts: [
        { text: "Apa syarat Normalisasi 3NF menurut dosen?", trap: false },
        { text: "Jelaskan properti ACID dalam transaksi database", trap: false },
        { text: "Kapan sebaiknya pakai B-Tree Index?", trap: false },
        { text: "Apa itu Kubernetes Pod dan Docker Swarm?", trap: true }
      ],
      materials: [
        {
          id: "mat-if-1",
          title: "Slide Pertemuan 4 — Normalisasi & Ketergantungan Fungsional",
          type: "Slide PPT",
          chunks: [
            {
              loc: "Slide #3",
              text: "Bentuk Normal Pertama (1NF) mewajibkan setiap atribut dalam relasi bernilai atomik (tidak boleh multivalued atau berisi kelompok berulang). Setiap baris harus memiliki primary key unik."
            },
            {
              loc: "Slide #7",
              text: "Bentuk Normal Kedua (2NF) mensyaratkan relasi sudah memenuhi 1NF dan tidak ada ketergantungan parsial (partial dependency), artinya seluruh atribut non-key harus bergantung penuh pada keseluruhan primary key komposit."
            },
            {
              loc: "Slide #11",
              text: "Bentuk Normal Ketiga (3NF) tercapai apabila relasi sudah memenuhi 2NF dan tidak memiliki ketergantungan transitif (transitive dependency), yaitu atribut non-key tidak boleh bergantung pada atribut non-key lainnya. Contoh dosen: Kode_Prodi -> Nama_Prodi di dalam tabel Mahasiswa harus dipisah ke tabel Prodi."
            },
            {
              loc: "Slide #14",
              text: "Boyce-Codd Normal Form (BCNF) adalah versi lebih ketat dari 3NF: untuk setiap ketergantungan fungsional non-trivial X -> Y, X wajib merupakan superkey."
            }
          ]
        },
        {
          id: "mat-if-2",
          title: "Transkrip Audio Kuliah — Transaksi ACID & Indexing",
          type: "Transkrip Audio",
          chunks: [
            {
              loc: "Audio 14:20",
              text: "Dalam sistem transaksi perbankan atau KRS kampus, properti ACID wajib dijaga. Atomicity berarti transaksi bersifat all-or-nothing: jika gagal di tengah jalan, seluruh perubahan di-rollback."
            },
            {
              loc: "Audio 18:40",
              text: "Consistency memastikan transaksi memindahkan database dari satu kondisi valid ke kondisi valid lainnya sesuai constraint. Isolation mencegah transaksi bersamaan saling mengintervensi sebelum commit, sedangkan Durability menjamin data yang sudah commit tetap tersimpan permanen meski listrik padam."
            },
            {
              loc: "Audio 32:10",
              text: "Tips ujian: B-Tree Index paling efektif dipakai untuk query pencarian kesamaan (=) dan rentang nilai (BETWEEN, >, <) pada kolom dengan kardinalitas tinggi. Namun hindari membuat terlalu banyak index di tabel yang sering mengalami INSERT atau UPDATE karena index ikut diperbarui."
            }
          ]
        }
      ],
      flashcards: [
        {
          id: "fc-if-1",
          q: "Apa syarat utama suatu tabel mencapai Bentuk Normal Ketiga (3NF)?",
          a: "Sudah memenuhi 2NF dan bebas dari ketergantungan transitif (atribut non-key tidak boleh bergantung pada atribut non-key lain).",
          citeMatId: "mat-if-1",
          citeLoc: "Slide #11",
          status: "review"
        },
        {
          id: "fc-if-2",
          q: "Jelaskan arti Atomicity dan Durability dalam properti ACID!",
          a: "Atomicity: transaksi all-or-nothing (rollback jika gagal). Durability: data yang sudah commit bertahan permanen meski sistem crash/listrik padam.",
          citeMatId: "mat-if-2",
          citeLoc: "Audio 14:20",
          status: "review"
        },
        {
          id: "fc-if-3",
          q: "Mengapa tidak disarankan membuat terlalu banyak B-Tree Index pada satu tabel?",
          a: "Karena setiap operasi INSERT atau UPDATE harus ikut memperbarui struktur index sehingga memperlambat penulisan data.",
          citeMatId: "mat-if-2",
          citeLoc: "Audio 32:10",
          status: "mastered"
        }
      ],
      quiz: [
        {
          q: "Atribut non-key Nama_Prodi bergantung pada Kode_Prodi (bukan langsung ke NIM sebagai primary key). Pelanggaran normalisasi apa yang terjadi?",
          options: [
            "Pelanggaran 1NF (atribut tidak atomik)",
            "Pelanggaran 2NF (ketergantungan parsial)",
            "Pelanggaran 3NF (ketergantungan transitif)",
            "Pelanggaran BCNF (kunci kandidat ganda)"
          ],
          correct: 2,
          citeMatId: "mat-if-1",
          citeLoc: "Slide #11",
          explain: "Pada Slide #11 dijelaskan bahwa ketergantungan atribut non-key terhadap atribut non-key lain (Kode_Prodi -> Nama_Prodi) adalah ketergantungan transitif yang melanggar 3NF."
        },
        {
          q: "Menurut rekaman kuliah dosen, kapan B-Tree Index bekerja paling efektif?",
          options: [
            "Pada kolom boolean dengan 2 nilai unik",
            "Pada query rentang (BETWEEN, >, <) di kolom berkardinalitas tinggi",
            "Pada tabel yang hanya berisi operasi INSERT terus-menerus",
            "Untuk menyimpan file gambar berukuran besar"
          ],
          correct: 1,
          citeMatId: "mat-if-2",
          citeLoc: "Audio 32:10",
          explain: "Di Audio 32:10 dosen menekankan B-Tree Index unggul untuk pencarian (=) dan rentang nilai pada kolom kardinalitas tinggi."
        },
        {
          q: "Properti ACID manakah yang mencegah dua transaksi bersamaan saling membaca data setengah jadi sebelum commit?",
          options: ["Atomicity", "Consistency", "Isolation", "Durability"],
          correct: 2,
          citeMatId: "mat-if-2",
          citeLoc: "Audio 18:40",
          explain: "Sesuai Audio 18:40, Isolation mencegah transaksi bersamaan saling mengintervensi sebelum proses commit selesai."
        }
      ]
    },
    {
      id: "ek1042",
      code: "EK1042",
      name: "Ekonomi Makro Pengantar",
      lecturer: "Prof. Ratna Sari, S.E., M.Sc.",
      quickPrompts: [
        { text: "Bagaimana rumus PDB pendekatan pengeluaran?", trap: false },
        { text: "Bedanya kebijakan fiskal ekspansif dan kontraktif?", trap: false },
        { text: "Apa penyebab inflasi demand-pull vs cost-push?", trap: false },
        { text: "Bagaimana cara kerja algoritma QuickSort di C++?", trap: true }
      ],
      materials: [
        {
          id: "mat-ek-1",
          title: "Slide Bab 3 — Pendapatan Nasional & PDB",
          type: "Slide PPT",
          chunks: [
            {
              loc: "Slide #5",
              text: "Produk Domestik Bruto (PDB / GDP) mengukur nilai pasar seluruh barang dan jasa akhir yang diproduksi di dalam batas wilayah suatu negara dalam periode tertentu, tanpa memandang kewarganegaraan produsen."
            },
            {
              loc: "Slide #8",
              text: "Rumus PDB pendekatan pengeluaran (expenditure approach): Y = C + I + G + (X - M), di mana C = Konsumsi rumah tangga, I = Investasi swasta, G = Belanja pemerintah, X = Ekspor, dan M = Impor."
            }
          ]
        },
        {
          id: "mat-ek-2",
          title: "Catatan Kuliah — Kebijakan Fiskal & Inflasi",
          type: "Catatan Kelas",
          chunks: [
            {
              loc: "Catatan Hal. 2",
              text: "Kebijakan fiskal ekspansif dilakukan saat resesi dengan menaikkan belanja pemerintah (G) atau menurunkan tarif pajak (T) guna mendorong permintaan agregat."
            },
            {
              loc: "Catatan Hal. 4",
              text: "Kebijakan fiskal kontraktif dilakukan saat ekonomi overheating dengan memangkas belanja pemerintah atau menaikkan pajak untuk menekan laju inflasi."
            },
            {
              loc: "Catatan Hal. 6",
              text: "Inflasi demand-pull terjadi ketika permintaan agregat melampaui kapasitas produksi ekonomi, sedangkan inflasi cost-push dipicu oleh kenaikan biaya produksi seperti harga energi atau upah."
            }
          ]
        }
      ],
      flashcards: [
        {
          id: "fc-ek-1",
          q: "Tuliskan rumus PDB dengan pendekatan pengeluaran!",
          a: "Y = C + I + G + (X - M) — Konsumsi + Investasi + Belanja Pemerintah + Ekspor Neto.",
          citeMatId: "mat-ek-1",
          citeLoc: "Slide #8",
          status: "review"
        },
        {
          id: "fc-ek-2",
          q: "Apa instrumen kebijakan fiskal ekspansif saat terjadi resesi?",
          a: "Menaikkan belanja pemerintah (G) dan/atau menurunkan tarif pajak (T) untuk mendorong permintaan agregat.",
          citeMatId: "mat-ek-2",
          citeLoc: "Catatan Hal. 2",
          status: "review"
        }
      ],
      quiz: [
        {
          q: "Dalam rumus PDB pendekatan pengeluaran Y = C + I + G + (X - M), komponen (X - M) merepresentasikan:",
          options: ["Pendapatan faktor neto luar negeri", "Ekspor neto", "Investasi bruto domestik", "Defisit anggaran pemerintah"],
          correct: 1,
          citeMatId: "mat-ek-1",
          citeLoc: "Slide #8",
          explain: "Slide #8 mendefinisikan X sebagai ekspor dan M sebagai impor, sehingga (X - M) adalah ekspor neto."
        },
        {
          q: "Inflasi yang dipicu oleh lonjakan harga bahan bakar dan bahan baku produksi disebut:",
          options: ["Demand-pull inflation", "Cost-push inflation", "Hyperinflation", "Deflationary spiral"],
          correct: 1,
          citeMatId: "mat-ek-2",
          citeLoc: "Catatan Hal. 6",
          explain: "Catatan Hal. 6 menjelaskan cost-push inflation bersumber dari kenaikan biaya produksi seperti energi dan upah."
        }
      ]
    },
    {
      id: "hk2015",
      code: "HK2015",
      name: "Hukum Perikatan & Kontrak",
      lecturer: "Dr. Bagus Prasetyo, S.H., LL.M.",
      quickPrompts: [
        { text: "Apa 4 syarat sah perjanjian Pasal 1320 KUHPerdata?", trap: false },
        { text: "Perbedaan wanprestasi dengan force majeure?", trap: false },
        { text: "Jelaskan rumus hukum Ohm dan rangkaian paralel", trap: true }
      ],
      materials: [
        {
          id: "mat-hk-1",
          title: "Slide Pertemuan 2 — Syarat Sah Perjanjian",
          type: "Slide PPT",
          chunks: [
            {
              loc: "Slide #4",
              text: "Pasal 1320 KUHPerdata menetapkan empat syarat sah perjanjian: (1) Sepakat mereka yang mengikatkan dirinya, (2) Kecakapan membuat suatu perikatan, (3) Suatu hal tertentu, dan (4) Suatu sebab yang halal."
            },
            {
              loc: "Slide #6",
              text: "Syarat 1 dan 2 disebut syarat subjektif: jika dilanggar, perjanjian dapat dibatalkan (vernietigbaar). Syarat 3 dan 4 disebut syarat objektif: jika dilanggar, perjanjian batal demi hukum (nietig / dianggap tidak pernah ada)."
            }
          ]
        },
        {
          id: "mat-hk-2",
          title: "Transkrip Kuliah — Wanprestasi vs Force Majeure",
          type: "Transkrip Audio",
          chunks: [
            {
              loc: "Audio 21:05",
              text: "Wanprestasi adalah kelalaian atau kesalahan debitur tidak memenuhi prestasi: tidak berprestasi sama sekali, terlambat berprestasi, atau berprestasi tidak sesuai perjanjian."
            },
            {
              loc: "Audio 26:45",
              text: "Force majeure (overmacht) terjadi jika pemenuhan prestasi terhalang oleh peristiwa tak terduga di luar kesalahan debitur (seperti bencana alam), sehingga debitur dibebaskan dari kewajiban ganti rugi."
            }
          ]
        }
      ],
      flashcards: [
        {
          id: "fc-hk-1",
          q: "Apa akibat hukum jika syarat objektif Pasal 1320 KUHPerdata dilanggar?",
          a: "Perjanjian batal demi hukum (nietig), artinya sejak awal dianggap tidak pernah ada.",
          citeMatId: "mat-hk-1",
          citeLoc: "Slide #6",
          status: "review"
        },
        {
          id: "fc-hk-2",
          q: "Apa beda akibat hukum wanprestasi dan force majeure?",
          a: "Wanprestasi timbul akibat kelalaian debitur (wajib ganti rugi); force majeure akibat keadaan memaksa di luar kesalahan debitur (bebas ganti rugi).",
          citeMatId: "mat-hk-2",
          citeLoc: "Audio 26:45",
          status: "review"
        }
      ],
      quiz: [
        {
          q: "Jika suatu kontrak dibuat oleh pihak yang belum cakap hukum (syarat subjektif), maka status hukum kontrak tersebut adalah:",
          options: ["Batal demi hukum (nietig)", "Dapat dibatalkan (vernietigbaar)", "Tetap sah tanpa syarat", "Otomatis menjadi force majeure"],
          correct: 1,
          citeMatId: "mat-hk-1",
          citeLoc: "Slide #6",
          explain: "Slide #6 menjelaskan pelanggaran syarat subjektif (sepakat/cakap) berakibat dapat dibatalkan (vernietigbaar)."
        }
      ]
    }
  ]
};
