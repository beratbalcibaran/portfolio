// Project cards and their detail view, in English and Turkish.
(function () {
  const svgUGV = `<svg viewBox="0 0 400 230" class="ugv"><defs><linearGradient id="ug" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22272e"/><stop offset="1" stop-color="#121418"/></linearGradient></defs>
    <rect x="0" y="0" width="400" height="230" fill="url(#ug)"/>
    <g stroke="#2f343c" stroke-width="1">${Array.from({ length: 13 }, (_, i) => `<line x1="${i * 32}" y1="0" x2="${i * 32}" y2="230"/>`).join('')}${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="${i * 32}" x2="400" y2="${i * 32}"/>`).join('')}</g>
    <g transform="translate(200 128)"><rect x="-110" y="-38" width="220" height="62" rx="10" fill="#2a2f37" stroke="#ffd23f" stroke-width="2"/>
    <rect x="-70" y="-62" width="90" height="26" rx="5" fill="#1b1f25" stroke="#5ad1f5" stroke-width="1.5"/><circle cx="40" cy="-52" r="9" fill="#1b1f25" stroke="#5ad1f5" stroke-width="1.5"/>
    ${[-80, -27, 27, 80].map(x => `<g transform="translate(${x} 34)"><circle r="22" fill="#121418" stroke="#4a515c" stroke-width="3"/><g class="spin"><line x1="-15" y1="0" x2="15" y2="0" stroke="#ffd23f" stroke-width="3"/><line x1="0" y1="-15" x2="0" y2="15" stroke="#ffd23f" stroke-width="3"/></g></g>`).join('')}
    <text x="-98" y="-8" fill="#ffd23f" font-family="JetBrains Mono" font-size="13">UGV · LiDAR · Jetson</text></g>
    <path d="M240 66 L360 20 M240 66 L380 70 M240 66 L350 112" stroke="#5ad1f5" stroke-opacity=".5" stroke-dasharray="4 5"/></svg>`;
  const svgUAV = `<svg viewBox="0 0 400 230"><rect width="400" height="230" fill="#111317"/>
    <circle cx="200" cy="115" r="96" fill="none" stroke="#23272e" stroke-dasharray="3 6"/><circle cx="200" cy="115" r="60" fill="none" stroke="#23272e" stroke-dasharray="3 6"/>
    <g transform="translate(200 115)"><g stroke="#4a515c" stroke-width="7" stroke-linecap="round"><line x1="-62" y1="-42" x2="62" y2="42"/><line x1="62" y1="-42" x2="-62" y2="42"/></g>
    <rect x="-24" y="-20" width="48" height="40" rx="9" fill="#2a2f37" stroke="#ffd23f" stroke-width="2"/><circle r="6" fill="#4ade80"/>
    ${[[-62, -42], [62, -42], [-62, 42], [62, 42]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="28" fill="rgba(90,209,245,.08)" stroke="#5ad1f5" stroke-width="1.5"><animate attributeName="r" values="26;30;26" dur="0.5s" repeatCount="indefinite"/></circle><circle r="5" fill="#ffd23f"/></g>`).join('')}</g>
    <text x="16" y="28" fill="#8a919c" font-family="JetBrains Mono" font-size="12">EKF · roll 0.4° · pitch -1.2°</text><text x="16" y="212" fill="#8a919c" font-family="JetBrains Mono" font-size="12">MISSION WP 3/7 · ALT 12.0 m</text></svg>`;
  const svgEOG = `<svg viewBox="0 0 400 230" class="eog"><rect width="400" height="230" fill="#0f1114"/>
    <g stroke="#1d2127">${Array.from({ length: 20 }, (_, i) => `<line x1="${i * 20}" y1="0" x2="${i * 20}" y2="230"/>`).join('')}${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${i * 20}" x2="400" y2="${i * 20}"/>`).join('')}</g>
    <path d="M0 120 L40 120 Q50 120 54 116 L60 60 L66 120 L120 120 L130 122 L150 122 L160 180 L170 122 L230 120 L240 118 L252 52 L258 52 L268 118 L320 120 L330 121 L342 176 L352 121 L400 120" fill="none" stroke="#ffd23f" stroke-width="2.5"/>
    <text x="14" y="24" fill="#8a919c" font-family="JetBrains Mono" font-size="12">EOG · AD620 + notch 50 Hz</text><text x="56" y="48" fill="#5ad1f5" font-family="JetBrains Mono" font-size="11">blink</text><text x="150" y="200" fill="#5ad1f5" font-family="JetBrains Mono" font-size="11">left</text><text x="244" y="42" fill="#5ad1f5" font-family="JetBrains Mono" font-size="11">up</text></svg>`;
  const bars = `<div class="bars">${Array.from({ length: 24 }, (_, i) => `<i style="animation-delay:${(i * 0.07) % 1.2}s;animation-duration:${0.8 + (i % 5) * 0.18}s"></i>`).join('')}</div>`;
  const paper = `<svg viewBox="0 0 400 230"><rect width="400" height="230" fill="#0f1114"/><g transform="translate(40 30)">
    <circle cx="0" cy="0" r="4" fill="#5ad1f5"/><circle cx="320" cy="6" r="4" fill="#5ad1f5"/><circle cx="10" cy="160" r="4" fill="#5ad1f5"/><circle cx="315" cy="166" r="4" fill="#5ad1f5"/>
    <path d="M60 120 C 110 40, 200 40, 260 110" fill="none" stroke="#4ade80" stroke-width="2.5"/>
    <path d="M60 126 C 112 52, 196 30, 262 102" fill="none" stroke="#ffd23f" stroke-width="2" stroke-dasharray="3 4"/>
    <g stroke="#5ad1f5" stroke-opacity=".35"><line x1="0" y1="0" x2="160" y2="58"/><line x1="320" y1="6" x2="160" y2="58"/><line x1="10" y1="160" x2="160" y2="58"/></g><circle cx="160" cy="58" r="7" fill="#ffd23f"/>
    <text x="40" y="190" fill="#8a919c" font-family="JetBrains Mono" font-size="12">— OptiTrack   - - Marvelmind</text></g></svg>`;

  const agro = `<svg viewBox="0 0 400 230"><rect width="400" height="230" fill="#0f1411"/>
    ${Array.from({ length: 6 }, (_, r) => `<rect x="34" y="${26 + r * 32}" width="332" height="14" rx="4" fill="#163020"/>` + Array.from({ length: 16 }, (_, c) => `<circle cx="${46 + c * 20.5}" cy="${33 + r * 32}" r="5" fill="${(r === 2 && c === 9) || (r === 4 && c === 4) ? '#ef4444' : '#2f6f3e'}"/>`).join('')).join('')}
    <path d="M20 49 H380 V81 H20 V113 H380 V145 H20 V177 H380" fill="none" stroke="#ffd23f" stroke-width="1.6" stroke-dasharray="5 5"/>
    <g transform="translate(232 113)"><rect x="-13" y="-9" width="26" height="18" rx="4" fill="#2a2f37" stroke="#ffd23f" stroke-width="1.5"/><circle r="22" fill="none" stroke="#5ad1f5" stroke-opacity=".5"><animate attributeName="r" values="10;26;10" dur="2.2s" repeatCount="indefinite"/></circle></g>
    <g fill="none" stroke="#ef4444" stroke-width="1.5"><circle cx="230.5" cy="97" r="10"/><circle cx="128" cy="161" r="10"/></g>
    <text x="16" y="220" fill="#8a919c" font-family="JetBrains Mono" font-size="11">TERRA-G · detect → verify → spot-spray → log</text></svg>`;

  const dash = `<svg viewBox="0 0 400 230"><rect width="400" height="230" fill="#0f1114"/>
    <g transform="translate(20 18)">
      <rect width="360" height="30" rx="7" fill="#181b20" stroke="#2f343c"/>
      <circle cx="18" cy="15" r="5" fill="#4ade80"><animate attributeName="opacity" values="1;.25;1" dur="1.6s" repeatCount="indefinite"/></circle>
      <text x="34" y="20" fill="#c2c6cd" font-family="JetBrains Mono" font-size="12">SERAVIP · ONLINE · 5 s</text>
      <text x="268" y="20" fill="#ffd23f" font-family="JetBrains Mono" font-size="12">23.4 °C</text>
    </g>
    <g transform="translate(20 62)">
      <rect width="222" height="150" rx="9" fill="#181b20" stroke="#2f343c"/>
      <g stroke="#23272e">${Array.from({ length: 5 }, (_, i) => `<line x1="12" y1="${28 + i * 26}" x2="210" y2="${28 + i * 26}"/>`).join('')}</g>
      <path d="M14 112 L36 100 L58 104 L80 86 L102 92 L124 70 L146 78 L168 58 L190 64 L208 48" fill="none" stroke="#ffd23f" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M14 128 L36 124 L58 118 L80 120 L102 110 L124 112 L146 104 L168 106 L190 98 L208 96" fill="none" stroke="#5ad1f5" stroke-width="2" stroke-dasharray="4 4"/>
      <text x="14" y="22" fill="#8a919c" font-family="JetBrains Mono" font-size="11">— temp   - - humidity</text>
    </g>
    <g transform="translate(258 62)">
      <rect width="122" height="150" rx="9" fill="#181b20" stroke="#2f343c"/>
      ${[['N', 38, '#4ade80'], ['P', 22, '#5ad1f5'], ['K', 72, '#ffd23f']].map(([k, v, c], i) => `<g transform="translate(16 ${34 + i * 38})"><text x="0" y="10" fill="#8a919c" font-family="JetBrains Mono" font-size="12">${k}</text><rect x="20" y="1" width="80" height="10" rx="5" fill="#23272e"/><rect x="20" y="1" width="${0.8 * v}" height="10" rx="5" fill="${c}"/></g>`).join('')}
      <text x="16" y="22" fill="#8a919c" font-family="JetBrains Mono" font-size="11">soil N-P-K</text>
    </g></svg>`;

  const leaf = `<svg viewBox="0 0 400 230"><rect width="400" height="230" fill="#0c1410"/>
    <g stroke="#15251b">${Array.from({ length: 13 }, (_, i) => `<line x1="${i * 32}" y1="0" x2="${i * 32}" y2="230"/>`).join('')}${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="${i * 32}" x2="400" y2="${i * 32}"/>`).join('')}</g>
    ${[[64, 150, 1], [168, 128, .92], [268, 158, 1.1], [344, 134, .85]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 48 V-6" stroke="#2f6f3e" stroke-width="3"/><path d="M0 10 C-26 6 -34 -10 -30 -24 C-12 -24 -2 -10 0 10Z" fill="#2a6b3a"/><path d="M0 2 C26 -2 34 -18 30 -32 C12 -32 2 -18 0 2Z" fill="#35823f"/><path d="M0 -14 C-20 -20 -24 -34 -20 -44 C-6 -42 -2 -28 0 -14Z" fill="#3d9447"/></g>`).join('')}
    <g fill="none" stroke="#ef4444" stroke-width="2"><rect x="134" y="74" width="68" height="60" rx="3"/></g>
    <rect x="132" y="56" width="124" height="18" rx="3" fill="#ef4444"/>
    <text x="139" y="69" fill="#fff" font-family="JetBrains Mono" font-size="11">leaf spot 0.91</text>
    <g fill="none" stroke="#ffd23f" stroke-width="2" stroke-dasharray="5 4"><rect x="312" y="92" width="62" height="52" rx="3"/></g>
    <text x="312" y="86" fill="#ffd23f" font-family="JetBrains Mono" font-size="11">check 0.58</text>
    <text x="14" y="26" fill="#8a919c" font-family="JetBrains Mono" font-size="11">416 x 416 · conf 0.50 · nms 0.30</text>
    <text x="14" y="218" fill="#8a919c" font-family="JetBrains Mono" font-size="11">row 3 · plant 118 · flagged for close-up</text></svg>`;

  const P = [
    { id: 'pcb', span: 'span3 tall', media: '<img src="assets/img/pcb-motor-driver.png" alt="Motor driver PCB layout" loading="lazy">',
      en: { tag: 'PCB DESIGN · ALTIUM · 2025', title: 'High-current DC motor driver board',
        short: 'Two-layer board for driving DC motors with four BTS7960B half-bridges, a power MOSFET, logic and operator controls. Layout done by me in Altium Designer.',
        long: ['Four <b>BTS7960B</b> half-bridges (IC1–IC4): two full H-bridges for two motors, each rated for tens of amps.', 'STB35NF10 power MOSFET (D²PAK) on the supply path, large electrolytic bulk capacitor, wide copper traces on the power side.', 'Logic section with two DIP ICs, a 3-state buffer, four potentiometers for speed / limit settings, four push buttons and five status LEDs.', 'Mostly single-sided routing on the bottom layer with a few top-layer jumpers, which keeps it easy to make in-house.', 'About 95 × 95 mm, 70+ components. Rendered here straight from the Altium file.'],
        chips: ['Altium Designer', 'Power electronics', 'H-bridge', 'BTS7960B', 'PCB layout'] },
      tr: { tag: 'PCB TASARIMI · ALTIUM · 2025', title: 'Yüksek akımlı DC motor sürücü kartı',
        short: 'Dört BTS7960B yarım köprü, güç MOSFET’i, lojik ve kontrol elemanlarıyla DC motor süren iki katmanlı kart. Altium Designer’da yerleşimini ben yaptım.',
        long: ['Dört adet <b>BTS7960B</b> yarım köprü (IC1–IC4): iki motor için iki tam H-köprü, her biri onlarca amper taşıyabilir.', 'Besleme yolunda STB35NF10 güç MOSFET’i (D²PAK), büyük elektrolitik kondansatör, güç tarafında geniş bakır yollar.', 'İki DIP entegre, 3-durumlu tampon, hız/limit ayarı için dört potansiyometre, dört buton ve beş durum LED’i olan lojik kısım.', 'Yolların çoğu alt katmanda, üstte sadece birkaç atlama; böylece kart atölyede kolayca üretilebilir.', 'Yaklaşık 95 × 95 mm, 70’ten fazla parça. Görüntü doğrudan Altium dosyasından çizildi.'],
        chips: ['Altium Designer', 'Güç elektroniği', 'H-köprü', 'BTS7960B', 'PCB yerleşimi'] } },
    { id: 'seravip', span: 'span3 tall', media: '<img src="assets/img/seravip.jpg" alt="SeraVip smart greenhouse" loading="lazy">',
      en: { tag: '<b>PROJECT LEAD</b> · TÜBİTAK 1812', title: 'SERAVIP smart greenhouse system',
        short: 'AI and image processing for greenhouses: disease and pest detection, irrigation optimization, solar power, and a live sensor dashboard from an ESP32 to the web.',
        long: ['Smart greenhouse management system, TÜBİTAK 1812 (investment-based entrepreneurship) programme. Its next step is AGROSPHERE.', 'Image processing with OpenCV / TensorFlow on a Raspberry Pi; solar panel and battery for autonomous operation.', 'Full application package written and filed: business plan, market sizing, financial projections, target-user breakdown, planned test sites, a letter of support from industry and a preliminary agreement with a grower.', 'Pitched to investors and industry several times.', '<a href="seravip/index.html" style="color:var(--yellow)">See the live sensor dashboard →</a>'],
        chips: ['ESP32', 'PHP / MySQL', 'OpenCV', 'TensorFlow', 'Raspberry Pi'] },
      tr: { tag: '<b>PROJE LİDERİ</b> · TÜBİTAK 1812', title: 'SERAVIP akıllı sera sistemi',
        short: 'Seralar için yapay zekâ ve görüntü işleme: hastalık ve zararlı tespiti, sulama optimizasyonu, güneş enerjisi ve ESP32’den web’e canlı sensör paneli.',
        long: ['TÜBİTAK 1812 (yatırım odaklı girişimcilik) programında akıllı sera yönetim sistemi. Bir sonraki adımı AGROSPHERE.', 'Raspberry Pi üzerinde OpenCV / TensorFlow ile görüntü işleme; otonom çalışma için güneş paneli ve akü.', 'Başvuru dosyasının tamamı yazılıp teslim edildi: iş planı, pazar büyüklüğü, finansal projeksiyonlar, hedef kitle dağılımı, planlanan test alanları, sektörden destek mektubu ve bir üreticiyle ön sözleşme.', 'Yatırımcılara ve sektöre defalarca sunuldu.', '<a href="seravip/index.html" style="color:var(--yellow)">Canlı sensör panelini gör →</a>'],
        chips: ['ESP32', 'PHP / MySQL', 'OpenCV', 'TensorFlow', 'Raspberry Pi'] } },
    { id: 'agrosphere', span: 'span3', media: `<div class="gen">${agro}</div>`,
      en: { tag: '<b>PROJECT LEAD</b> · NEXT STEP AFTER SERAVIP', title: 'AGROSPHERE autonomous greenhouse robot',
        short: 'The continuation of SERAVIP: a robot that finds plant disease early, checks it on the spot, sprays only the plant that needs it and logs every treatment for export controls.',
        long: ['Closed loop in four steps: <b>detect</b> (TERRA-G patrols the rows; cameras at several heights and one looking under the leaves, AI marks symptoms), <b>verify</b> (it returns to the plant with a close-up and a soil probe for moisture, EC and temperature), <b>treat</b> (nozzle-level spot spraying), <b>record</b> (CUBE software logs place, time, dose and active ingredient, warns about pre-harvest intervals and writes GLOBALG.A.P.-ready reports).', 'Aimed at pesticide-residue rejections of greenhouse vegetables exported to the EU.', 'Satellite positioning is weak under the greenhouse cover, so the robot localizes with LiDAR, visual SLAM and indoor positioning; the accuracy is measured against motion capture with the method from my research at the University of Ferrara.', 'Offered as Robotics-as-a-Service. Earlier concept work: system architecture of a multispectral drone plus a custom ground robot, wiring and hardware layout of the mobile base, 3D models in Blender, project web platform.'],
        chips: ['System architecture', 'SLAM', 'Computer vision', 'Spot spraying', 'Blender'] },
      tr: { tag: '<b>PROJE LİDERİ</b> · SERAVIP’İN DEVAMI', title: 'AGROSPHERE otonom sera robotu',
        short: 'SERAVIP’in devamı: bitki hastalığını erken bulan, yerinde doğrulayan, sadece gereken bitkiyi ilaçlayan ve her uygulamayı ihracat denetimi için kayda geçiren bir robot.',
        long: ['Dört adımlı kapalı döngü: <b>algıla</b> (TERRA-G sıralar arasında devriye gezer; farklı yüksekliklerdeki kameralar ve yaprak altına bakan bir kamera, yapay zekâ belirtileri işaretler), <b>doğrula</b> (yakın plan görüntü ve nem, EC, sıcaklık ölçen zemin sondasıyla bitkiye geri döner), <b>müdahale et</b> (nozül bazında noktasal ilaçlama), <b>kaydet</b> (CUBE yazılımı konum, zaman, doz ve etken maddeyi kaydeder, hasat öncesi bekleme süresi uyarısı verir, GLOBALG.A.P.’e uygun rapor üretir).', 'AB’ye ihraç edilen sera sebzelerindeki pestisit kalıntısı retlerine yönelik.', 'Sera örtüsü altında uydu konumlama zayıf olduğundan robot LiDAR, görsel SLAM ve iç mekân konumlamayla yerini bulur; doğruluk, Ferrara Üniversitesi’ndeki araştırmamın yöntemiyle hareket yakalamaya karşı ölçülür.', 'Hizmet olarak robotik (RaaS) modeliyle sunulur. Önceki konsept çalışması: multispektral drone ve özel kara robotunun sistem mimarisi, mobil tabanın kablolama ve donanım yerleşimi, Blender’da 3D modeller, proje web platformu.'],
        chips: ['Sistem mimarisi', 'SLAM', 'Bilgisayarlı görü', 'Noktasal ilaçlama', 'Blender'] } },
    { id: 'dashboard', span: 'span3', media: `<div class="gen">${dash}</div>`,
      en: { tag: 'IOT · ESP32 → PHP → MYSQL → BROWSER', title: 'Live greenhouse sensor dashboard',
        short: 'The sensor chain behind SERAVIP, built end to end: an ESP32 in the greenhouse posts a reading every 5 seconds and the browser draws it live.',
        long: ['<b>Sensor</b>: 10 kΩ NTC thermistor in a divider on an ESP32 ADC pin; the temperature comes from the beta equation (β = 3950, 25 °C reference), not from a library.',
          '<b>Link</b>: the ESP32 joins Wi-Fi and sends one URL-encoded POST every 5 s; it checks the HTTP status code and reports a lost connection on the serial console.',
          '<b>Server</b>: a PHP endpoint validates the fields and inserts temperature, humidity and soil N-P-K into a MySQL table; a second endpoint returns the last 20 rows as JSON in chronological order.',
          '<b>Front end</b>: the dashboard polls that JSON and plots temperature and humidity on a live chart with N-P-K bars, an online indicator and the latest values.',
          'Built as the measurement backbone of SERAVIP, and the piece AGROSPHERE’s logging grew out of.', '<a href="seravip/index.html" style="color:var(--yellow)">Open the dashboard and the signal chain →</a>'],
        chips: ['ESP32', 'Arduino C++', 'PHP', 'MySQL', 'Chart.js'] },
      tr: { tag: 'IOT · ESP32 → PHP → MYSQL → TARAYICI', title: 'Canlı sera sensör paneli',
        short: 'SERAVIP’in arkasındaki sensör zincirini uçtan uca kurdum: seradaki ESP32 5 saniyede bir ölçüm gönderiyor, tarayıcı canlı çiziyor.',
        long: ['<b>Sensör</b>: ESP32 ADC pininde gerilim bölücüye bağlı 10 kΩ NTC termistör; sıcaklık hazır kütüphaneyle değil, beta denklemiyle (β = 3950, 25 °C referans) hesaplanıyor.',
          '<b>Bağlantı</b>: ESP32 Wi-Fi’ye bağlanıp 5 saniyede bir URL kodlu tek POST atıyor; HTTP durum kodunu kontrol ediyor ve bağlantı koptuğunda seri porta bildiriyor.',
          '<b>Sunucu</b>: PHP uç noktası alanları doğrulayıp sıcaklık, nem ve toprak N-P-K değerlerini MySQL tablosuna yazıyor; ikinci uç nokta son 20 kaydı kronolojik sırada JSON olarak döndürüyor.',
          '<b>Arayüz</b>: panel bu JSON’u periyodik olarak çekip sıcaklık ve nemi canlı grafikte, N-P-K’yı çubuklarda, son değerleri ve çevrimiçi durumunu üstte gösteriyor.',
          'SERAVIP’in ölçüm altyapısı olarak kuruldu; AGROSPHERE’in kayıt sistemi de buradan büyüdü.', '<a href="seravip/index.html" style="color:var(--yellow)">Paneli ve sinyal zincirini aç →</a>'],
        chips: ['ESP32', 'Arduino C++', 'PHP', 'MySQL', 'Chart.js'] } },
    { id: 'ugv', span: 'span3', media: `<div class="gen">${svgUGV}</div>`,
      en: { tag: 'JAN 2024 – AUG 2025 · HARDWARE & SYSTEMS', title: 'Heavy-duty autonomous ground vehicle',
        short: 'Autonomous ground vehicle for payloads up to 300 kg: LiDAR perception, Jetson for high-level computing, ESP32 / Arduino for the motors.',
        long: ['Custom autonomous ground vehicle for transporting payloads of up to <b>300 kg</b>.', 'Perception layer with LiDAR and environmental sensors as the base for autonomous navigation.', 'Split computing: NVIDIA Jetson Orin Nano for high-level processing, Arduino and ESP microcontrollers for low-level motor and actuator control.', 'The high-current driver board on the left of this grid came out of this vehicle’s drivetrain.'],
        chips: ['Jetson Orin Nano', 'LiDAR', 'ESP32', 'C/C++', 'Python'] },
      tr: { tag: 'OCAK 2024 – AĞU 2025 · DONANIM VE SİSTEM', title: 'Ağır yük otonom kara aracı',
        short: '300 kg’a kadar yük taşıyan otonom kara aracı: LiDAR ile algılama, üst seviye işlem için Jetson, motorlar için ESP32 / Arduino.',
        long: ['<b>300 kg</b>’a kadar yük taşımak için özel tasarım otonom kara aracı.', 'Otonom navigasyonun temeli olarak LiDAR ve çevre sensörlerinden oluşan algılama katmanı.', 'Bölünmüş işlem mimarisi: üst seviye işlem için NVIDIA Jetson Orin Nano, motor ve eyleyici kontrolü için Arduino ve ESP mikrodenetleyiciler.', 'Bu listedeki yüksek akımlı sürücü kartı da bu aracın tahrik sisteminden çıktı.'],
        chips: ['Jetson Orin Nano', 'LiDAR', 'ESP32', 'C/C++', 'Python'] } },
    { id: 'paper', span: 'span3', media: `<div class="gen">${paper}</div>`,
      en: { tag: 'RESEARCH · UNIVERSITY OF FERRARA', title: 'Ultrasonic indoor positioning on a mobile robot',
        short: 'Characterising a Marvelmind ultrasonic system on the moving KELO robot against OptiTrack motion capture, with real numbers from two campaigns. Co-author.',
        long: ['<i>Ultrasonic Indoor Positioning on a Mobile Robot: Characterisation and Beacon Map Correction</i> — A. D’Antona, <b>B. B. Balcı</b>, M. Bonfè. Submitted to IEEE I2MTC 2027.',
          'Four stationary beacons and one mobile hedgehog, logged against an OptiTrack V120:Trio reference at 120 Hz while the robot drove a route and stopped at marked points.',
          'Measured on the first run: 4692 position packets, 99.8 % valid, mean update rate <b>5.76 Hz</b>, inter-arrival time 173 ms median, device clock drift 0.92 % against the PC clock and 3.9 ms arrival jitter once that drift is removed.',
          'Accuracy at the stop points: <b>2.1 cm</b> median static jitter and a 3.8 cm mean / 9.5 cm worst leave-one-out offset to the reference, against 1.06 mm marker error on the OptiTrack side.',
          'A repeat campaign over 40 points and 2339 s reproduced the behaviour, and a correction brings logged positions back when a beacon height was entered wrong in the map.',
          'All of it from my own logs, parsing and analysis in Python; the paper written in LaTeX.', '<a href="#pubs" style="color:var(--yellow)">Full reference in Publications →</a>'],
        chips: ['Marvelmind', 'OptiTrack', 'Python', 'Measurement', 'LaTeX'] },
      tr: { tag: 'ARAŞTIRMA · FERRARA ÜNİVERSİTESİ', title: 'Mobil robotta ultrasonik iç mekân konumlama',
        short: 'Hareket eden KELO robotunda Marvelmind ultrasonik sistemin OptiTrack hareket yakalamaya karşı karakterizasyonu; iki kampanyadan gerçek sayılarla. Ortak yazar.',
        long: ['<i>Ultrasonic Indoor Positioning on a Mobile Robot: Characterisation and Beacon Map Correction</i> — A. D’Antona, <b>B. B. Balcı</b>, M. Bonfè. IEEE I2MTC 2027’ye gönderildi.',
          'Dört sabit işaretçi ve bir gezgin alıcı, robot güzergâhı sürüp işaretli noktalarda dururken 120 Hz’de çalışan OptiTrack V120:Trio referansına karşı kaydedildi.',
          'İlk turda ölçülenler: 4692 konum paketi, %99,8 geçerli, ortalama güncelleme hızı <b>5,76 Hz</b>, paket aralığı medyan 173 ms, cihaz saatinin PC saatine göre %0,92 kayması ve bu kayma giderildikten sonra 3,9 ms varış titreşimi.',
          'Durak noktalarında doğruluk: medyan <b>2,1 cm</b> duruş titreşimi, referansa göre birini-dışarıda-bırak yöntemiyle ortalama 3,8 cm / en kötü 9,5 cm sapma; OptiTrack tarafında işaretçi hatası 1,06 mm.',
          '40 nokta ve 2339 saniyelik tekrar kampanyası aynı davranışı doğruladı; haritaya işaretçi yüksekliği yanlış girildiğinde kayıtlı konumları geri getiren bir düzeltme yöntemi geliştirildi.',
          'Kayıtlar, ayrıştırma ve analiz bana ait, Python ile; makale LaTeX’te yazıldı.', '<a href="#pubs" style="color:var(--yellow)">Künyenin tamamı Yayınlar bölümünde →</a>'],
        chips: ['Marvelmind', 'OptiTrack', 'Python', 'Ölçüm', 'LaTeX'] } },
    { id: 'uav', span: 'span2', media: `<div class="gen">${svgUAV}</div>`,
      en: { tag: 'NOV 2025 – FEB 2026 · EMBEDDED', title: 'Autonomous UAV systems',
        short: 'Autonomous missions on Orange Cube / Pixhawk with Raspberry Pi and Arduino companions, sensor fusion with an Extended Kalman Filter.',
        long: ['Software for Orange Cube / Pixhawk flight controllers to fly autonomous missions.', 'Raspberry Pi and Arduino companion boards programmed in C++ and Python.', 'Sensor fusion with an Extended Kalman Filter (MPU6050 IMU) and autonomous navigation logic.'],
        chips: ['Pixhawk', 'EKF', 'C++', 'Python', 'MPU6050'] },
      tr: { tag: 'KAS 2025 – ŞUB 2026 · GÖMÜLÜ', title: 'Otonom İHA sistemleri',
        short: 'Orange Cube / Pixhawk ile otonom görevler, Raspberry Pi ve Arduino yardımcı kartlar, Genişletilmiş Kalman Filtresi ile sensör füzyonu.',
        long: ['Otonom uçuş görevleri için Orange Cube / Pixhawk uçuş kontrolcüsü yazılımı.', 'C++ ve Python ile programlanan Raspberry Pi ve Arduino yardımcı kartlar.', 'Genişletilmiş Kalman Filtresi (MPU6050 IMU) ile sensör füzyonu ve otonom navigasyon mantığı.'],
        chips: ['Pixhawk', 'EKF', 'C++', 'Python', 'MPU6050'] } },
    { id: 'eog', span: 'span2', media: `<div class="gen">${svgEOG}</div>`,
      en: { tag: 'SEP 2024 – JAN 2025 · HARDWARE & FIRMWARE', title: 'Eye-controlled computer interface (EOG)',
        short: 'Assistive device: people who lost speech or motor abilities move a cursor with their eyes and blinks.',
        long: ['Detects the electrical potential around the eyes (electrooculography) to control a computer cursor.', 'Analog front-end: AD620 instrumentation amplifier, notch and band-pass active filters for microvolt-level signals.', 'Real-time DSP on an ESP32 removes EMG and 50 Hz mains noise and turns left / right / up / down and blink patterns into commands.'],
        chips: ['AD620', 'Active filters', 'DSP', 'ESP32', 'C++'] },
      tr: { tag: 'EYL 2024 – OCA 2025 · DONANIM VE GÖMÜLÜ YAZILIM', title: 'Gözle kontrol edilen bilgisayar arayüzü (EOG)',
        short: 'Yardımcı cihaz: konuşma ya da hareket yetisini kaybetmiş kişiler imleci gözleri ve göz kırpmalarıyla hareket ettirir.',
        long: ['Gözlerin çevresindeki elektriksel potansiyeli (elektrookülografi) algılayıp bilgisayar imlecini kontrol eder.', 'Analog ön kat: AD620 enstrümantasyon yükselteci, mikrovolt seviyesindeki sinyaller için çentik ve bant geçiren aktif filtreler.', 'ESP32 üzerinde gerçek zamanlı DSP, EMG ve 50 Hz şebeke gürültüsünü temizler; sağ / sol / yukarı / aşağı ve göz kırpma desenlerini komuta çevirir.'],
        chips: ['AD620', 'Aktif filtre', 'DSP', 'ESP32', 'C++'] } },
    { id: 'mount', span: 'span2', media: '<div class="mount-view" id="mountView" data-src="assets/models/lidar-mount.stl"><span class="loading">3D</span></div>',
      en: { tag: 'MECHANICAL DESIGN · 3D PRINTING', title: 'LiDAR mount for the KELO robot',
        short: 'The bracket that holds the Hokuyo scanner on the robot, designed from scratch and 3D printed. Drag to rotate the real part.',
        long: ['Version 7 of the mount, after six earlier prints: the first ones put the scan plane too low and clipped the chassis, and the fixing holes moved every revision until the scanner sat level.',
          'Designed around the robot’s own mounting pattern so it bolts on without modifying the platform, and around the Hokuyo URG-04LX field of view so the frame never enters the scan.',
          'Printed in-house and exported as a sliced 3MF for repeat prints; the model in this card is the same STL that went to the printer.',
          'The scanner position it sets is what the whole navigation stack’s laser frame is calibrated against.'],
        chips: ['CAD', '3D printing', 'STL / 3MF', 'Hokuyo URG-04LX'] },
      tr: { tag: 'MEKANİK TASARIM · 3D BASKI', title: 'KELO robotu için LiDAR tutucu',
        short: 'Hokuyo tarayıcıyı robota bağlayan parça; sıfırdan tasarlanıp 3D yazıcıda basıldı. Gerçek parçayı döndürmek için sürükle.',
        long: ['Tutucunun 7. sürümü; önceki altı baskıdan sonra: ilk denemelerde tarama düzlemi çok aşağıda kalıp şasiye giriyordu, bağlantı delikleri de tarayıcı tam yatay oturana kadar her sürümde yer değiştirdi.',
          'Robotun kendi bağlantı deseni etrafında tasarlandı, böylece platformda değişiklik yapmadan vidalanıyor; Hokuyo URG-04LX’in görüş alanı gözetildiği için gövde taramaya hiç girmiyor.',
          'Kendi imkânlarımızla basıldı ve tekrar baskılar için dilimlenmiş 3MF olarak saklandı; bu karttaki model, yazıcıya giden STL’nin aynısı.',
          'Belirlediği tarayıcı konumu, tüm navigasyon yığınının lazer çerçevesinin kalibre edildiği referans.'],
        chips: ['CAD', '3D baskı', 'STL / 3MF', 'Hokuyo URG-04LX'] } },
    { id: 'emotion', span: 'span3', media: `<div class="gen">${bars}</div>`,
      en: { tag: 'RASPBERRY PI · MACHINE LEARNING', title: 'Real-time speech emotion recognition',
        short: 'Recognizes emotions from the tone of voice only, not the words, live on a Raspberry Pi with LCD and LED feedback.',
        long: ['MLP neural network (scikit-learn) trained on the RAVDESS dataset, wrapped in a scaler + encoder pipeline and cached to disk so the Pi does not retrain on every boot.',
          '322 acoustic features per clip with Librosa: MFCC, chroma and mel spectrogram.',
          'Voice activity detection on a 48 kHz PyAudio stream with separate speech and silence thresholds, a 0.8 s silence timeout and a 10 s minimum recording rule so short noises never reach the classifier.',
          'Result shown on a 16×2 I²C LCD and three GPIO LEDs — green, yellow, red — for positive, neutral and negative.',
          'Runs headless on the Pi: plug it in, speak, and the verdict appears on the display.'],
        chips: ['scikit-learn', 'Librosa', 'PyAudio', 'Raspberry Pi', 'I²C LCD'] },
      tr: { tag: 'RASPBERRY PI · MAKİNE ÖĞRENMESİ', title: 'Gerçek zamanlı konuşmadan duygu tanıma',
        short: 'Duyguyu kelimelerden değil sadece ses tonundan, Raspberry Pi üzerinde canlı olarak tanır; sonucu LCD ve LED’lerle gösterir.',
        long: ['RAVDESS veri setiyle eğitilmiş MLP sinir ağı (scikit-learn); ölçekleyici + kodlayıcı hattına sarılıp diske kaydediliyor, böylece Pi her açılışta yeniden eğitmiyor.',
          'Librosa ile kayıt başına 322 akustik öznitelik: MFCC, chroma ve mel spektrogram.',
          '48 kHz PyAudio akışında ses aktivitesi algılama: konuşma ve sessizlik için ayrı eşikler, 0,8 s sessizlik zaman aşımı ve 10 s en kısa kayıt kuralı; böylece kısa gürültüler sınıflandırıcıya hiç ulaşmıyor.',
          'Sonuç 16×2 I²C LCD ekranda ve üç GPIO LED’inde gösteriliyor — yeşil, sarı, kırmızı — pozitif, nötr ve negatif için.',
          'Pi üzerinde ekransız çalışıyor: fişe tak, konuş, sonuç ekrana düşüyor.'],
        chips: ['scikit-learn', 'Librosa', 'PyAudio', 'Raspberry Pi', 'I²C LCD'] } },
    { id: 'yolo', span: 'span3', media: `<div class="gen">${leaf}</div>`,
      en: { tag: 'COMPUTER VISION \u00b7 OPENCV', title: 'Plant detection for the greenhouse',
        short: 'The camera step of the greenhouse robot: a live stream that finds the plants in a row and flags the ones showing symptoms.',
        long: ['OpenCV DNN running YOLO on a live camera stream, 416 \u00d7 416 input, 0.5 confidence threshold and 0.3 non-maximum suppression, with per-class colours and boxes drawn back onto the frame.',
          'Started on YOLOv3 with Darknet weights to get the pipeline and the thresholds right, then moved to a YOLOv8 nano model for the speed needed on a moving robot.',
          'Each detection carries a row and plant index, so a flagged plant can be found again for the close-up and the soil probe instead of being treated on the spot.',
          'This is the <b>detect</b> stage of AGROSPHERE\u2019s detect \u2192 verify \u2192 treat \u2192 record loop, and the reason the robot sprays single plants rather than whole rows.'],
        chips: ['OpenCV', 'YOLOv3 / v8', 'Python', 'NumPy', 'Edge inference'] },
      tr: { tag: 'B\u0130LG\u0130SAYARLI G\u00d6R\u00dc \u00b7 OPENCV', title: 'Sera i\u00e7in bitki tespiti',
        short: 'Sera robotunun kamera aya\u011f\u0131: s\u0131radaki bitkileri bulan ve belirti g\u00f6sterenleri i\u015faretleyen canl\u0131 ak\u0131\u015f.',
        long: ['Canl\u0131 kamera ak\u0131\u015f\u0131nda YOLO \u00e7al\u0131\u015ft\u0131ran OpenCV DNN; 416 \u00d7 416 giri\u015f, 0,5 g\u00fcven e\u015fi\u011fi, 0,3 maksimum olmayan bast\u0131rma, s\u0131n\u0131f baz\u0131nda renkler ve kareler kareye geri \u00e7iziliyor.',
          'Hat ve e\u015fikler otursun diye Darknet a\u011f\u0131rl\u0131klar\u0131yla YOLOv3 ile ba\u015flad\u0131, sonra hareket eden robotta gereken h\u0131z i\u00e7in YOLOv8 nano modeline ta\u015f\u0131nd\u0131.',
          'Her tespit sat\u0131r ve bitki numaras\u0131 ta\u015f\u0131yor; b\u00f6ylece i\u015faretlenen bitki yerinde ila\u00e7lanmak yerine yak\u0131n plan ve zemin sondas\u0131 i\u00e7in sonradan tekrar bulunabiliyor.',
          'Bu, AGROSPHERE\u2019in alg\u0131la \u2192 do\u011frula \u2192 m\u00fcdahale et \u2192 kaydet d\u00f6ng\u00fcs\u00fcn\u00fcn <b>alg\u0131la</b> aya\u011f\u0131 ve robotun t\u00fcm s\u0131ray\u0131 de\u011fil tek tek bitkileri ila\u00e7layabilmesinin sebebi.'],
        chips: ['OpenCV', 'YOLOv3 / v8', 'Python', 'NumPy', 'U\u00e7ta \u00e7\u0131kar\u0131m'] } },
  ];

  const bento = document.getElementById('bento');
  const modal = document.getElementById('modal');
  if (!bento) return;
  const L = () => (window.getLang ? window.getLang() : 'en');
  const MORE = { en: 'Details →', tr: 'Ayrıntılar →' };

  function render() {
    const lang = L();
    bento.innerHTML = P.map(p => {
      const t = p[lang];
      return `<button class="card ${p.span}" data-id="${p.id}" aria-haspopup="dialog">
        <div class="media">${p.media}</div>
        <div class="body"><div class="tag">${t.tag}</div><h3>${t.title}</h3><p>${t.short}</p>
        <div class="chips">${t.chips.slice(0, 4).map(c => `<span>${c}</span>`).join('')}</div><div class="more">${MORE[lang]}</div></div></button>`;
    }).join('');
    bento.querySelectorAll('.card').forEach(c => c.addEventListener('click', e => {
      if (e.target.closest('.mount-view')) return;   // dragging the 3D model should not open the dialog
      open(c.dataset.id);
    }));
    if (window.observeReveal) window.observeReveal(bento);
    document.dispatchEvent(new Event('mountready'));
  }
  function open(id) {
    const p = P.find(x => x.id === id), t = p[L()];
    const media = p.id === 'mount' ? '<img src="assets/img/kelo-robot.jpg" alt="">' : p.media.replace(' loading="lazy"', '');
    modal.querySelector('.modal-card').innerHTML = `<button class="x" aria-label="Close">×</button><div class="m-media">${media}</div>
      <div class="m-body"><div class="tag" style="font:500 12px var(--mono);color:var(--muted);margin-bottom:10px">${t.tag}</div><h3>${t.title}</h3><p>${t.short}</p>
      <ul>${t.long.map(l => `<li>${l}</li>`).join('')}</ul><div class="chips">${t.chips.map(c => `<span>${c}</span>`).join('')}</div></div>`;
    modal.hidden = false; document.body.style.overflow = 'hidden';
    modal.querySelector('.x').focus();
    modal.querySelector('.x').onclick = close;
  }
  function close() { modal.hidden = true; document.body.style.overflow = ''; }
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) close(); });
  document.addEventListener('langchange', render);
  render();
})();
