import fs from 'fs';
import path from 'path';

const raw = JSON.parse(fs.readFileSync('C:/Users/orkun/.gemini/antigravity/brain/7e96f1fe-bc72-41aa-975d-368af4653db0/scratch/raw_extracted.json', 'utf8'));
const repo = 'C:/Users/orkun/.gemini/antigravity/scratch/maxwell-emlak-onizleme';
const meta = JSON.parse(fs.readFileSync(path.join(repo, 'data', 'medya-meta.json'), 'utf8'));

// Map remote orig path -> local WebP path
const origToLocal = new Map();
for (const [rel, m] of Object.entries(meta)) {
  if (m.orig) origToLocal.set(m.orig, rel);
}

// Photo index reordering per raw index (0-based) based on visual inspection of contact sheets
// Ensures cover [0] and hover-preview [1] are bright living rooms, views, or facades — never toilets/garages
const PHOTO_ORDER = {
  0: [0, 1, 3, 2, 4],
  1: [2, 1, 0, 3, 4],
  2: [4, 0, 3, 2, 1],
  3: [4, 2, 0, 3, 1],
  4: [4, 1, 2, 3, 0],
  5: [3, 2, 1, 4, 0],
  6: [0, 1, 4, 2, 3],
  7: [2, 3, 4, 0, 1],
  8: [0, 2, 3, 4, 1],
  9: [4, 2, 1, 0, 3],
  10: [1, 0, 4, 2, 3],
  11: [4, 0, 3, 1, 2],
  12: [0, 2, 1, 4, 3],
  13: [0, 4, 2, 1, 3],
  14: [1, 0, 3, 2, 4],
  15: [0, 1, 4, 3, 2],
  16: [0, 4, 1, 2, 3],
  17: [0, 4, 2, 1, 3],
  18: [0, 2, 1, 3, 4],
  19: [2, 0, 4, 1, 3],
  20: [0, 2, 1, 4, 3],
  21: [0, 2, 1, 4, 3],
  22: [0, 3, 1, 2, 4],
  23: [3, 0, 1, 4, 2],
  25: [4, 0, 1, 2, 3],
  26: [0, 1, 3, 2, 4],
  27: [0, 1, 2, 3, 4],
  28: [4, 3, 2, 0, 1],
  29: [1, 2, 0, 4, 3],
  30: [0, 2, 3, 4, 1],
  31: [0, 2, 1, 4, 3],
  32: [4, 0, 2, 3, 1],
  33: [4, 0, 1, 2, 3],
  34: [2, 4, 1, 0, 3],
  35: [0, 2, 4, 3, 1],
  36: [1, 0, 3, 2, 4],
  37: [0, 1, 4, 3, 2],
  38: [0, 4, 2, 3, 1],
  39: [1, 0, 4, 2, 3],
  40: [0, 2, 3, 4, 1],
  41: [1], // Only [1] is the actual Moda project floor plan; [0],[2],[3] were accidentally mixed from listings #1,#0,#2
  43: [0, 2, 1, 3, 4],
  44: [2, 3, 0, 1, 4],
  58: [4, 0, 1, 2, 3],
  59: [1, 4, 2, 0, 3],
  60: [3, 0, 4, 1, 2]
};

// Curated clean titles, semt overrides, and spec fixes per raw index
const OVERRIDES = {
  0: { baslik: "Ethem Efendi'de 1 Yaşında Binada Açık Mutfaklı 3+1 Daire", semt: "Erenköy", oneCikan: true },
  1: { baslik: "Caddebostan Sahilde Teraslı 3+2 Çatı Dubleksi", semt: "Caddebostan", tip: "Dubleks", sahileMesafeM: 300,
       aciklama: "Caddebostan sahiline 300 metre yürüme mesafesinde, 1 yaşındaki iskanlı binada yer alan 3+2 çatı dubleksi.\n\n160 m² net kullanım alanına sahip dairede balkon ve teras kullanımı, çift banyo, jeneratör, hidrofor ile açık ve kapalı otopark imkânı bulunuyor." },
  2: { baslik: "Ömerpaşa'da Katta Tek, Numaralı Otoparklı 2+1 Daire", semt: "Erenköy", bulunduguKat: "2" },
  3: { baslik: "Şaşkınbakkal Sahilde Deniz Manzaralı 3+1 Daire", semt: "Şaşkınbakkal", denizManzarasi: true,
       aciklama: "Şaşkınbakkal sahil hattında, Bağdat Caddesi'ne birkaç adım mesafede yer alan deniz manzaralı 3+1 daire.\n\n120 m² net kullanım alanına sahip taşınmazda ankastre mutfak, çift banyo, balkon ile açık ve kapalı otopark bulunuyor. Konut kullanımının yanı sıra yabancı satışına ve iş yeri kullanımına da uygundur." },
  4: { baslik: "Çiftehavuzlar'da Bağdat Caddesi'ne Yakın 1 Yıllık Binada 3+1 Daire", semt: "Göztepe", binaYasi: "1",
       aciklama: "Çiftehavuzlar'ın seçkin sokaklarından birinde, Bağdat Caddesi'ne yürüme mesafesindeki 1 yıllık prestijli binada yer alan 3+1 daire.\n\n102 m² net kullanım alanına sahip dairede ferah ve aydınlık salon, balkon, ebeveyn banyosu ile açık ve kapalı otopark olanakları yer alıyor. Hem oturum hem de yatırım için nitelikli bir alternatif sunuyor." },
  5: { baslik: "Ömerpaşa'da 10 Yıllık Binada Kapalı Otoparklı 3+1 Ara Kat Daire", semt: "Erenköy",
       aciklama: "Ömerpaşa ile Ethem Efendi Caddesi arasında, Marmaray ve Bağdat Caddesi'ne yürüme mesafesinde yer alan 10 yıllık binada 3+1 ara kat daire.\n\n90 m² net kullanım alanına sahip dairede ankastre mutfak, ebeveyn banyosu, doğalgaz kombi ısıtma ile açık ve kapalı otopark imkânı bulunuyor." },
  6: { baslik: "Fenerbahçe'de Kalamış Marina'ya Yakın Az Katlı Binada 3+1 Daire", semt: "Fenerbahçe", sahileMesafeM: 300, denizManzarasi: true,
       aciklama: "Fenerbahçe'de Kalamış Marina'ya 300 metre, Feneryolu Marmaray İstasyonu'na 500 metre mesafede, 6 katlı iskanlı binanın 4. katında yer alan kısmi deniz manzaralı 3+1 daire.\n\n105 m² net kullanım alanına sahip dairede çift balkon, Franke ankastre mutfak seti (ocak, fırın, davlumbaz) ve kapalı otopark mevcuttur." },
  7: { baslik: "Suadiye'de 34 m² Salonlu, Çift Otoparklı 3+1 Daire", semt: "Suadiye",
       aciklama: "Suadiye'de 2016 yapımı bakımlı binanın 4. katında yer alan, geniş salon planıyla öne çıkan 3+1 daire.\n\n34 m² salon, 10 m² Lineadecor mutfak ve 14, 9, 8 m² oda dağılımına sahip dairede elektrikli panjur, sabit apartman görevlisi ile açık ve kapalı otopark bulunuyor." },
  8: { baslik: "Göztepe'de Bağdat Caddesi'ne 4. Paralelde Havuzlu Sıfır 3+1 Daire", semt: "Göztepe", bulunduguKat: "Giriş",
       aciklama: "Bağdat Caddesi'ne 4. paralelde, peyzajlı ve yüzme havuzlu sıfır binada yer alan, hiç kullanılmamış ferah 3+1 daire.\n\n105 m² net kullanım alanına sahip dairede çift banyo, 7/24 güvenlik hizmeti ve kapalı otoparkta numaralı araç yeri bulunuyor." },
  9: { baslik: "Göztepe Taş Mektep Sokak'ta Peyzajlı Sitede 4+1 Daire", semt: "Göztepe",
       aciklama: "Göztepe Mahallesi Taş Mektep Sokak'ta, 2014 Selimoğlu İnşaat yapımı peyzajlı binanın 5. katında yer alan güney cepheli 4+1 daire.\n\n135 m² net kullanım alanına sahip dairede geniş salon ve ayrı yemek bölümü, çift balkon, ebeveyn banyosu, kiler/depo alanı ve her daireye özel numaralı kapalı otopark yeri mevcuttur. Kamelyalı yeşil alan ve çocuk oyun alanına sahip binada daire randevuyla gösterilmekte olup 2 ay içinde boş teslim edilecektir (noter onaylı tahliye taahhütnamesi mevcuttur)." },
  10: { baslik: "Caddebostan'da 180 m² Net, Çift Tapulu 5+1 Geniş Daire", semt: "Caddebostan", banyo: 2,
        aciklama: "Caddebostan'da sahile, parklara ve Bağdat Caddesi'ne yürüme mesafesinde, 14 yaşındaki bakımlı binanın 9. katında yer alan 180 m² net kullanım alanlı 5+1 daire.\n\nİki ayrı dairenin birleştirilmesiyle oluşturulan özel planı sayesinde geniş salon, büyük mutfak, ebeveyn banyosu, ana banyo, ayrı çamaşır odası ve kiler alanları sunar. Çift tapulu yapısı sayesinde tek bir geniş aile evi konforunun yanı sıra ileride iki bağımsız daire olarak değerlendirilme esnekliği de sağlar." },
  11: { baslik: "Şaşkınbakkal'da Kısmi Deniz Manzaralı 150 m² Net 4+1 Daire", semt: "Şaşkınbakkal", denizManzarasi: true,
        aciklama: "Şaşkınbakkal'ın merkezi konumunda, 14 katlı binanın 12. katında yer alan kısmi deniz manzaralı ve ferah 4+1 daire.\n\n150 m² net (180 m² brüt) geniş kullanım alanına sahip daire; yüksek kat avantajı, aydınlık cephesi, balkonu ve otopark imkânıyla bölgede nadir bulunan geniş metrekareli aile dairelerinden biridir." },
  12: { baslik: "Büyükada Gülistan Caddesi'nde Denize Sıfır Müstakil Ticari Bina", semt: "Büyükada", ilce: "Adalar", tip: "Bina", oda: "7+2", brutM2: 360, denizManzarasi: true, sahileMesafeM: 0, oneCikan: true,
        aciklama: "Büyükada'nın en işlek aksı olan Gülistan Caddesi üzerinde, denize sıfır konumda, 260 m² müstakil tapulu arsası ve 3,5 katlı binasıyla komple satılık ticari gayrimenkul.\n\nToplam 330 m² net (360 m² brüt) kapalı alana ve yaklaşık 150 m² bahçe/teras kullanımına sahip yapıda; bodrum, giriş ve 1. katlarda yüzer metrekarelik 2+1 bölümler, çatı katında ise 30 m² oda yer almaktadır. Restoran, kafe, zincir mağaza, butik otel veya kurumsal yatırım için yüksek görünürlük sunar." },
  13: { baslik: "Erenköy'de Bağdat Caddesi'ne 2 Dakika Mesafede Sıfır 3+1 Daire", semt: "Erenköy", bulunduguKat: "2", katSayisi: "13",
        aciklama: "Erenköy'de Bağdat Caddesi'ne yalnızca 2 dakika yürüme mesafesinde, sıfır ve kat mülkiyetli (iskanlı) binada hemen oturuma hazır 3+1 daire.\n\n40 m² geniş salonu, kullanışlı balkonu, ankastre mutfağı, ebeveyn banyosu ve 2 araçlık açık/kapalı otopark imkânıyla konforlu bir şehir yaşamı sunar." },
  14: { baslik: "Caddebostan Renda Sokak'ta Balkonlu Sıfır 3+1 Daire", semt: "Caddebostan",
        aciklama: "Caddebostan'ın merkezi ve sakin sokaklarından Renda Sokak'ta, sıfır binanın 3. katında yer alan 85 m² net kullanım alanlı 3+1 daire.\n\nGeniş balkonlu, ankastre mutfaklı, klimalı ve çift banyolu dairede ısı ve ses yalıtımı, jeneratör, hidrofor ile açık ve kapalı otopark imkânı bulunmaktadır." },
  15: { baslik: "Erenköy'de Bağdat Caddesi'ne 2 Sokak Mesafede 3+1 Daire", semt: "Erenköy",
        aciklama: "Erenköy'de Bağdat Caddesi'ne yalnızca iki sokak mesafedeki prestijli binanın 7. katında yer alan 3+1 daire.\n\n91 m² net kullanım alanına sahip taşınmazda ebeveyn banyosu, doğalgaz kombi ısıtma ve otopark imkânı mevcuttur." },
  16: { baslik: "Göztepe'de Bağdat Caddesi'ne 4. Binada Çift Otoparklı 3+1 Daire", semt: "Göztepe",
        aciklama: "Göztepe'de Bağdat Caddesi'ne 4. binada, 2017 yapımı 12 katlı binanın 2. katında yer alan 3+1 daire.\n\n36 m² geniş salonu ile toplam 110 m² net kullanım alanına sahip dairede geniş balkon, ebeveyn banyosu, 2 araçlık otopark hakkı ve daireye özel numaralı depo alanı bulunmaktadır." },
  17: { baslik: "Erenköy'de Marmaray'a Çok Yakın 100 m² Net 3+1 Daire", semt: "Erenköy", bulunduguKat: "3", katSayisi: "10",
        aciklama: "Erenköy'de Marmaray İstasyonu'na ve çarşıya birkaç adım, Bağdat Caddesi'ne 10 dakika yürüme mesafesinde yer alan 3+1 daire.\n\n30 m² salonu ile toplam 100 m² net kullanım alanı sunan dairede ankastre mutfak, ebeveyn banyosu ve otopark imkânı bulunuyor." },
  18: { baslik: "Ethem Efendi Caddesi'nde Güvenlikli Binada 172 m² Net 4+1 Daire", semt: "Erenköy",
        aciklama: "Erenköy Ethem Efendi Caddesi üzerinde, Bağdat Caddesi'ne 3. binada yer alan 172 m² net (220 m² brüt) 4+1 daire.\n\nYerden ısıtmalı, 3 banyolu, 6 m² balkonlu ve 5 m² özel depolu dairenin bulunduğu binada 24 saat güvenlik, fitness salonu, çift asansör ve 2 katlı kapalı otoparkta 3 araçlık numaralı park yeri (+1 misafir otoparkı) mevcuttur." },
  19: { baslik: "Caddebostan'da Kapanmaz Deniz Manzaralı Teraslı 4+2 Dubleks", semt: "Caddebostan", tip: "Dubleks", denizManzarasi: true, oneCikan: true,
        aciklama: "Caddebostan'ın en seçkin sokaklarından birinde, kapanmaz deniz ve Adalar manzarasına hâkim özel mimarili 4+2 çatı dubleksi.\n\n210 m² net (260 m² brüt) kullanım alanı, 4 banyosu ve 20 m² panoramik terasıyla üst segment konfor arayanlar için nadir bulunan bir portföydür." },
  20: { baslik: "Feneryolu İstasyonu Yakınında Önü Açık 3+1 Daire", semt: "Feneryolu",
        aciklama: "Feneryolu Marmaray İstasyonu'na yürüme mesafesinde, 11 katlı binanın 9. katında yer alan önü kapanmaz 3+1 daire.\n\n110 m² net kullanım alanına sahip dairede çift asansör ve numaralı otopark imkânı bulunmaktadır." },
  21: { baslik: "Suadiye Sahil Tarafında Butik Binada Kapalı Otoparklı 3+1 Daire", semt: "Suadiye",
        aciklama: "Suadiye'de Bağdat Caddesi'nin sahil tarafında, 5 katlı butik binanın 3. katında yer alan 95 m² net 3+1 daire.\n\nAydınlık salonu, ebeveyn banyosu ve kapalı otopark olanaklarıyla sahile yürüme mesafesinde huzurlu bir yaşam sunar." },
  22: { baslik: "Caddebostan Yalı Parselinde 100 m² Bahçe Kullanımlı 7+1 Dubleks", semt: "Caddebostan", tip: "Dubleks", oda: "7+1", banyo: 3, denizManzarasi: true, sahileMesafeM: 50, oneCikan: true,
        aciklama: "Caddebostan sahilinde, 1.700 m² yalı parseli içerisindeki 8 daireli özel binada yer alan, 100 m² müstakil bahçe kullanımlı 320 m² net bahçe dubleksi.\n\nGeniş kış bahçesi, ferah salonları ve yüksek arsa payıyla hem ayrıcalıklı bir sahil yaşamı hem de güçlü bir uzun vadeli yatırım değeri sunar." },
  23: { baslik: "Caddebostan Sahil Parselinde Yüksek Giriş 2+1 Daire", semt: "Caddebostan", bulunduguKat: "Yüksek Giriş", sahileMesafeM: 150,
        aciklama: "Caddebostan sahil parselinde, sahile 2 dakika yürüme mesafesinde ve Bağdat Caddesi ile sosyal yaşam noktalarının yanı başında yer alan sıfır binada 2+1 yüksek giriş daire." },
  24: { baslik: "Moda İskelesi'ne 50 Metre Mesafede Ön Kullanımlı Satılık Dükkân", semt: "Moda", tip: "İşyeri", oda: "", sahileMesafeM: 50,
        aciklama: "Moda'nın en değerli noktasında, Moda İskelesi'ne yalnızca 50 metre mesafede yer alan toplam 120 m² kullanım alanlı ticari taşınmaz.\n\n40 m² kapalı kullanım alanında mutfak bölümü, çift lavabo ve oturma alanı; önünde ise işletmeler için büyük avantaj sağlayan yaklaşık 80 m² açık ön kullanım alanı bulunmaktadır. Kafe, butik işletme, galeri veya danışmanlık ofisi için yüksek yaya trafiğine sahiptir." },
  25: { baslik: "Erenköy'de Kapanmaz Deniz Manzaralı, Havuzlu Sitede Yenilenmiş 3+1", semt: "Erenköy", banyo: 2, denizManzarasi: true,
        aciklama: "Erenköy ile Suadiye kesişiminde, 2019 Birgen İnşaat yapımı 20 katlı prestijli binanın 16. katında yer alan kapanmaz deniz manzaralı, komple yenilenmiş 3+1 daire.\n\n100 m² net kullanım alanına sahip dairede yerden ısıtma, ebeveyn banyosu, yüzme havuzu, fitness salonu, 7/24 güvenlik ile açık ve kapalı otopark bulunuyor. Anahtar ofisimizdedir." },
  26: { baslik: "Erenköy'de Havuzlu ve Saunalı Sitede Yenilenmiş 3+1 Daire", semt: "Erenköy",
        aciklama: "Erenköy'de Bağdat Caddesi'ne çok yakın konumda, 7/24 güvenlikli, yüzme havuzlu ve saunalı prestijli sitede yer alan 14. kat 3+1 daire.\n\n101 m² net kullanım alanına sahip daire baştan sona yenilenmiş olup hemen oturuma hazırdır." },
  27: { baslik: "Caddebostan Sahilde Büyük Kulüp Yakını Katta Tek 3+1 Daire", semt: "Caddebostan", sahileMesafeM: 250,
        aciklama: "Caddebostan sahil hattında, Irmak Okulları ve Büyük Kulüp komşuluğunda yer alan sıfır binada katta tek 3+1 daire.\n\n38 m² salonu ve 20 m² ebeveyn banyolu ana yatak odasıyla toplam 125 m² net alan sunan dairede balkon, çift asansör ve otopark mevcuttur." },
  28: { baslik: "Caddebostan'da Bağdat Caddesi'ne 4. Binada Deniz Manzaralı 4+1", semt: "Caddebostan", denizManzarasi: true, oneCikan: true,
        aciklama: "Caddebostan'da Bağdat Caddesi'ne 4. binada, 14 katlı binanın 12. katında yer alan önü açık ve deniz manzaralı 4+1 daire.\n\n40 m² salonu ile toplam 135 m² net (170 m² brüt) kullanım alanına sahip dairede balkon, ebeveyn banyosu, otomatik panjur, çift asansör, jeneratör ve her daireye özel otopark alanı bulunmaktadır." },
  29: { baslik: "Caddebostan Plajyolu'nda Sıfır Binada Balkonlu 3+1 Daire", semt: "Caddebostan", sahileMesafeM: 300,
        aciklama: "Caddebostan Plajyolu'nda, hem sahile hem Bağdat Caddesi'ne yürüme mesafesindeki sıfır binanın en üst katında yer alan 120 m² net 3+1 daire.\n\nGeniş balkonlu, ebeveyn banyolu ve aydınlık cepheli yaşam alanı sunar." },
  30: { baslik: "Caddebostan Sahile 1. Paralelde Kapanmaz Deniz Manzaralı Dubleks", semt: "Caddebostan", tip: "Dubleks", oda: "3+2", denizManzarasi: true, sahileMesafeM: 100,
        aciklama: "Caddebostan sahiline birinci paralelde, kapanmaz deniz manzarasına sahip 170 m² net çatı dubleksi.\n\nAlt katında 3 yatak odası; üst katında ise geniş salon, çalışma alanı ve deniz manzaralı teras yer almaktadır." },
  31: { baslik: "Erenköy'de Bağdat Caddesi ve Marmaray Arasında Köşe 3+1 Daire", semt: "Erenköy",
        aciklama: "Erenköy'de Marmaray İstasyonu ile Bağdat Caddesi arasında, aydınlık köşe binanın 1. katında yer alan 94 m² net kullanım alanlı 3+1 daire." },
  32: { baslik: "Caddebostan Sahile 1. Paralelde Deniz Manzaralı 125 m² 3+1 Daire", semt: "Caddebostan", denizManzarasi: true, sahileMesafeM: 120,
        aciklama: "Caddebostan sahiline birinci paralelde, 15 katlı binanın 14. katında yer alan güney cepheli ve deniz manzaralı 3+1 daire.\n\n125 m² net kullanım alanına sahip dairede ebeveyn banyosu, giyinme odası, kiler ve balkonun yanı sıra kapalı otoparkta 2 araçlık park yeri ve çift asansör bulunmaktadır." },
  33: { baslik: "Caddebostan Sahilde 240 m² Net Teraslı 4+2 Sıfır Dubleks", semt: "Caddebostan", tip: "Dubleks", oda: "4+2", sahileMesafeM: 200,
        aciklama: "Caddebostan sahil hattında sıfır binada yer alan, 240 m² net (355 m² brüt) genişliğe sahip 4+2 çatı dubleksi.\n\n40 m² alt kat salonu, 43 m² üst kat salonu, 41 m² ebeveyn süiti ve geniş terasıyla ferah aile yaşamı için tasarlanmıştır." },
  34: { baslik: "Şaşkınbakkal'da Komple Yenilenmiş 135 m² Net 4+1 Daire", semt: "Şaşkınbakkal",
        aciklama: "Şaşkınbakkal'da yeşilliklere bakan önü açık konumda, üst segment malzemelerle baştan sona yenilenmiş 4+1 daire.\n\n33,5 m² salon ve 19,5 m² ebeveyn yatak odasıyla toplam 135 m² net kullanım alanı sunan dairede tüm odalarda elektrikli panjur, çift asansör, bina görevlisi ve kapalı otopark hakkı mevcuttur." },
  35: { baslik: "Bostancı'da Cadde ve Ulaşıma Yakın Sıfır 2+1 Daire", semt: "Bostancı",
        aciklama: "Bostancı'da Bağdat Caddesi ve Minibüs Yolu'na yürüme mesafesindeki sıfır binanın 3. katında yer alan 80 m² net 2+1 daire.\n\nYerden ısıtma sistemi, çift banyo, su deposu ile açık ve kapalı otopark olanaklarına sahip olup oturuma hazırdır." },
  36: { baslik: "Kozyatağı Kaya Sultan Sokak'ta 2025 Yapımı 2+1 Daire", semt: "Kozyatağı",
        aciklama: "Kozyatağı'nın merkezi noktalarından Kaya Sultan Sokak'ta, 2025 yapımı sıfır binanın 6. katında yer alan 60 m² net 2+1 daire.\n\nYerden ısıtmalı, açık mutfaklı ve elektrikli panjurlu dairede açık ve kapalı otopark imkânı bulunmaktadır." },
  37: { baslik: "Ömerpaşa Caddesi'nde Havuzlu ve Güvenlikli Sitede 3+1 Ara Dubleks", semt: "Göztepe", tip: "Dubleks", netM2: 125,
        aciklama: "Ömerpaşa Caddesi üzerinde, 24 saat güvenlikli ve açık yüzme havuzlu sitede yer alan 125 m² net 3+1 ara kat dubleks.\n\nAlt katta salon, mutfak ve banyo; üst katta ise ebeveyn banyolu ana yatak odası dahil 3 yatak odası ve genel banyo yer alır. Daireye ait 2 araçlık otopark hakkı mevcuttur." },
  38: { baslik: "Göztepe'de Bağdat Caddesi'ne Yakın 5 Yaşında Binada 5+1 Dubleks", semt: "Göztepe", tip: "Dubleks", oda: "5+1",
        aciklama: "Göztepe'nin sakin ve merkezi sokağında, Bağdat Caddesi'ne 5 dakika ve Marmaray'a yürüme mesafesindeki 5 yaşında binada yer alan 170 m² net 5+1 çatı dubleksi.\n\nAlt katta 90 m² 3+1 yaşam alanı; üst katta ise 2 adet ebeveyn banyolu yatak odası, mutfak ve teras bulunmaktadır." },
  39: { baslik: "Göztepe Okullar Bölgesi'nde Komple Yenilenmiş 123 m² Net 3+1 Daire", semt: "Göztepe",
        aciklama: "Göztepe Okullar Bölgesi'nde, Bağdat Caddesi ve Marmaray'a yürüme mesafesinde, nitelikli malzemelerle komple yenilenmiş 123 m² net 3+1 daire.\n\n34,5 m² balkonlu geniş salon, 17,5 m² ebeveyn odası, 13 m² kapalı mutfak ile 12,5 ve 9,5 m² oda planına sahiptir. Tüm odalarda otomatik panjur, çift asansör, bina görevlisi ve otopark mevcuttur." },
  40: { baslik: "Caddebostan Sahilde Kısmi Deniz Manzaralı, Yerden Isıtmalı 3+1", semt: "Caddebostan", denizManzarasi: true, sahileMesafeM: 180, oneCikan: true,
        aciklama: "Caddebostan sahiline 6. binada, 10 katlı yeni binanın 9. katında yer alan kısmi deniz manzaralı 120 m² net 3+1 daire.\n\nBalkon dahil tüm yaşam alanlarında yerden ısıtma sistemi, çift banyo, 2 adet klima ve kapalı otopark imkânı sunmaktadır." },
  41: { baslik: "Moda Sahile Yakın Projeden Satılık 1+1 Daire", semt: "Moda", durum: "Projeden", danisman: "Maxwell Emlak Ofisi", danismanTel: "05335673720", sahileMesafeM: 200,
        aciklama: "Moda sahiline yürüme mesafesinde, 4 katlı butik projenin 2. katında yer alan 45 m² net 1+1 daire.\n\nIsı ve ses yalıtımlı, jeneratörlü ve modern banyo donanımlı yeni proje portföyüdür." },
  42: { baslik: "Erenköy Merkezde 2018 Yapımı Kapalı Otoparklı 3+1 Daire", semt: "Erenköy", otopark: "Kapalı Otopark (Numaralı)",
        aciklama: "Erenköy'ün merkezi konumunda, Divan Pastanesi'ne 600 metre, Bağdat Caddesi, sahil ve Marmaray'a yürüme mesafesinde 2018 yapımı 3+1 daire.\n\n100 m² net kullanım alanına sahip dairenin çift katlı kapalı otoparkta numaralı araç yeri bulunmaktadır." },
  43: { baslik: "Maltepe Bağlarbaşı'nda Metro ve Marmaray'a Yakın Bakımlı 2+1", semt: "Maltepe", ilce: "Maltepe",
        aciklama: "Maltepe Bağlarbaşı Mahallesi'nde, metro ve Marmaray istasyonlarına yürüme mesafesinde, komple tadilatlı ve masrafsız 75 m² net 2+1 daire." },
  44: { baslik: "Kadıköy Merkez İş Hanında Yatırımlık 55 m² Satılık Dükkân", semt: "Kadıköy", tip: "İşyeri", oda: "",
        aciklama: "Kadıköy'ün bilinen ticaret noktalarından Derya İş Merkezi'nde, yoğun yaya trafiğine sahip giriş katta 55 m² net satılık dükkân.\n\nYüksek kiralama talebi gören konumuyla hem kendi işini Kadıköy merkezde konumlandırmak isteyenler hem de düzenli kira getirisi arayan yatırımcılar için uygundur." },
  45: { baslik: "Suadiye'de Merkezi Konumda 90 m² Devren Kiralık Kafe", semt: "Suadiye", tip: "İşyeri", oda: "",
        aciklama: "Suadiye'nin yaya trafiği yüksek noktasında, 90 m² net kullanım alanına sahip devren kiralık kafe işletmesi. Detaylı envanter ve devir koşulları için danışmanımızla iletişime geçebilirsiniz." },
  46: { baslik: "Bostancı Metro Yanında Katta Tek 440 m² Kiralık Ofis Katı", semt: "Bostancı", tip: "İşyeri", oda: "Katta Tek",
        aciklama: "Bostancı Metro İstasyonu'nun hemen yanında, 5 katlı iş binasının 4. katında yer alan katta tek 440 m² net kiralık ofis katı.\n\nÇift girişli, çift asansörlü, kombi ısıtmalı, gece güvenlikli ve açık otoparklı yapısıyla kurumsal genel müdürlük ve ofis kullanımlarına uygundur." },
  47: { baslik: "Suadiye'de Bağdat Caddesi'ne 150 m Mesafede Sıfır 3+1 Daire", semt: "Suadiye" },
  48: { baslik: "Erenköy Bahariyeli Sokak'ta 42 m² Salonlu 3+1 Daire", semt: "Erenköy" },
  49: { baslik: "Caddebostan Hamam Sokak'ta Katta Tek 3+1 Daire", semt: "Caddebostan" },
  50: { baslik: "Çiftehavuzlar Bağdat Caddesi Üzerinde İş Yerine Uygun 3+1 Daire", semt: "Göztepe" },
  51: { baslik: "Caddebostan Sahilde Katta Tek 130 m² Net 4+1 Daire", semt: "Caddebostan" },
  52: { baslik: "Şaşkınbakkal'da Yenilenmiş 2+1 Daire", semt: "Şaşkınbakkal" },
  53: { baslik: "Caddebostan Sahilde 86 m² Net 3+1 Daire", semt: "Caddebostan" },
  54: { baslik: "Erenköy'de Bağdat Caddesi'ne Yakın 2+1 Daire", semt: "Erenköy" },
  55: { baslik: "Fenerbahçe Sahilde Deniz Manzaralı 145 m² Net 4+1 Daire", semt: "Fenerbahçe", denizManzarasi: true },
  56: { baslik: "Suadiye'de Bağdat Caddesi'ne 1 Dakika Mesafede Katta Tek 5+1", semt: "Suadiye", durum: "Taslak" },
  57: { baslik: "Caddebostan'da Sahil ve Parka Yakın Projeden 3+1 Daire", semt: "Caddebostan",
        aciklama: "Caddebostan'da sahile ve parka çok yakın konumda inşa edilen yeni projede, 105 m² net kullanım alanlı 3+1 daire.\n\nBalkonlu ve ebeveyn banyolu dairede açık ve kapalı otopark, jeneratör ve su deposu bulunmaktadır." },
  58: { baslik: "Caddebostan Sahilde Deniz Manzaralı Projeden 4+1 Daire", semt: "Caddebostan", denizManzarasi: true,
        aciklama: "Caddebostan sahil hattında A+ inşaat standartlarında yükselen projede, 13 katlı binanın 11. katında yer alan deniz manzaralı 4+1 daire.\n\n34,5 m² geniş salon, 14 m² kapalı mutfak, 18,5 m² ebeveyn odası ile 12,5, 11 ve 10,5 m² oda dağılımına sahip olup toplam 130 m² net (175 m² brüt) kullanım alanı sunar. Tüm odalarda elektrikli panjur, çift asansör ve bina görevlisi mevcuttur." },
  59: { baslik: "Caddebostan'da Bahçe Kullanımlı Projeden 1+1 Daire", semt: "Caddebostan",
        aciklama: "Caddebostan'da merkezi konumda devam eden projede, bahçe kullanımlı 42 m² net (65 m² brüt) 1+1 daire." },
  60: { baslik: "Bostancı'da Deniz ve Adalar Manzaralı Teraslı 4+2 Dubleks", semt: "Bostancı", tip: "Dubleks", oda: "4+2", denizManzarasi: true,
        aciklama: "Bostancı'nın merkezi konumunda, Marmaray, metro ve deniz ulaşımına yürüme mesafesinde yer alan deniz ve Adalar manzaralı 175 m² net (210 m² brüt) 4+2 çatı dubleksi.\n\nAlt katta 2 oda, salon, mutfak, balkon ve ebeveyn banyosu; üst katta ise 29 m² salon, 27 m² yatak odası, 7 m² çalışma odası ve 12 m² manzaralı teras yer almaktadır. Pay ölçerli merkezi ısıtma, çift asansör ve otopark mevcuttur." }
};

function parseDateISO(trDate) {
  const p = (trDate || '').split('.');
  if (p.length === 3) return `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}`;
  return '2026-04-01';
}

function cleanOtopark(val) {
  if (!val || /^yok/i.test(val)) return '';
  if (/ikisi/i.test(val)) return 'Açık ve Kapalı Otopark';
  if (/kapalı/i.test(val)) return 'Kapalı Otopark';
  if (/açık/i.test(val)) return 'Açık Otopark';
  return val;
}

function cleanKat(val) {
  if (!val) return '';
  if (/^giriş$/i.test(val)) return 'Giriş Kat';
  return val;
}

const gmMap = { 'MADEN': 'Büyükada', 'CAFERAĞA': 'Moda', 'BAĞLARBAŞI MAH': 'Maltepe', 'FFENERYOLU': 'Feneryolu' };
const tc = s => s.toLocaleLowerCase('tr').replace(/(^|[\s(])(\p{L})/gu, (m,a,b) => a + b.toLocaleUpperCase('tr')).replace(/'(\p{Lu})/gu,(m,b)=>"'"+b.toLocaleLowerCase('tr'));

const ilanlar = raw.DATA.map((d, i) => {
  const ov = OVERRIDES[i] || {};
  const slug = d.href.replace(/^ilan\//, '').replace(/\/+$/, '');
  const rawMah = (raw.MAHS[i] || '').trim();
  const defaultSemt = gmMap[rawMah] || (rawMah ? tc(rawMah) : 'Kadıköy');
  const semt = ov.semt || defaultSemt;
  const ilce = ov.ilce || (semt === 'Büyükada' ? 'Adalar' : semt === 'Maltepe' ? 'Maltepe' : 'Kadıköy');

  // Map and reorder local WebP photos
  const rawImgs = (d.imgs || []).map(p => origToLocal.get(p)).filter(Boolean);
  let fotograflar = rawImgs;
  if (PHOTO_ORDER[i]) {
    fotograflar = PHOTO_ORDER[i].map(idx => rawImgs[idx]).filter(Boolean);
  }

  const fiyat = parseInt((d.price || '').replace(/\D/g, ''), 10) || 0;
  const aidatNum = parseInt((d.f['Aidat (₺)'] || '').replace(/\D/g, ''), 10) || 0;
  const netM2 = ov.netM2 !== undefined ? ov.netM2 : (parseInt(d.f['m² (Net)'], 10) || null);
  const brutM2 = ov.brutM2 !== undefined ? ov.brutM2 : (parseInt(d.f['m² (Brüt)'], 10) || null);
  const banyo = ov.banyo !== undefined ? ov.banyo : (parseInt(d.f['Banyo Sayısı'], 10) || null);

  const isCommercial = ov.tip === 'İşyeri' || ov.tip === 'Bina' || d.f['Emlak Tipi'] === 'İşyeri' || /DÜKKAN|OFİS|KAFE|SATILIK BİNA/.test(d.title);
  const tip = ov.tip || (isCommercial ? 'İşyeri' : 'Daire');
  let oda = ov.oda !== undefined ? ov.oda : (isCommercial ? '' : (d.f['Oda Sayısı'] || ''));
  const tRoom = (d.title.match(/(\d)\+(\d)/) || [])[0];
  if (!ov.oda && !isCommercial && tRoom && oda !== tRoom) oda = tRoom;

  const seaMatch = ((d.desc || '').match(/(sahil|deniz)\w*\s*(\d{2,4})\s*(m\b|metre|mt)/i) || [])[2];
  const sahileMesafeM = ov.sahileMesafeM !== undefined ? ov.sahileMesafeM : (seaMatch ? parseInt(seaMatch, 10) : null);
  const denizManzarasi = ov.denizManzarasi !== undefined ? ov.denizManzarasi : /DENİZ MANZARA|DENİZE SIFIR|YALI/i.test(d.title + ' ' + (d.desc || ''));

  const danisman = ov.danisman || (d.agent === 'Maxwell Emlak' ? 'Maxwell Emlak Ofisi' : d.agent);
  const danismanTel = ov.danismanTel || (/\d{10}/.test((d.agentTel || '').replace(/\D/g, '')) ? d.agentTel : '05335673720');

  return {
    sira: i + 1,
    slug,
    durum: ov.durum || d.durum,
    tip,
    oneCikan: !!ov.oneCikan,
    baslik: ov.baslik || tc(d.title),
    orijinalBaslik: d.title,
    fiyat,
    paraBirimi: 'TRY',
    ilce,
    semt,
    oda,
    netM2,
    brutM2,
    banyo,
    bulunduguKat: ov.bulunduguKat !== undefined ? ov.bulunduguKat : cleanKat(d.f['Bulunduğu Kat'] || ''),
    katSayisi: ov.katSayisi !== undefined ? ov.katSayisi : (d.f['Kat Sayısı'] || ''),
    binaYasi: ov.binaYasi !== undefined ? ov.binaYasi : (d.f['Bina Yaşı'] || ''),
    isitma: d.f['Isıtma'] || '',
    otopark: ov.otopark !== undefined ? ov.otopark : cleanOtopark(d.f['Otopark']),
    balkon: /^var$/i.test(d.f['Balkon'] || ''),
    teras: /^var$/i.test(d.f['Teras'] || ''),
    asansor: /^var$/i.test(d.f['Asansör'] || ''),
    esyali: /^evet$/i.test(d.f['Eşyalı Mı?'] || ''),
    kullanimDurumu: d.f['Kullanım Durumu'] || '',
    krediyeUygun: /^evet$/i.test(d.f['Krediye Uygun'] || ''),
    tapuDurumu: d.f['Tapu Durumu'] || '',
    aidat: aidatNum > 0 ? aidatNum : null,
    denizManzarasi,
    sahileMesafeM,
    tarih: parseDateISO(d.f['İlan Tarihi']),
    danisman,
    danismanTel,
    aciklama: ov.aciklama !== undefined ? ov.aciklama : (d.desc || '').trim(),
    kapak: fotograflar[0] || '',
    fotograflar
  };
});

// Site configuration & curated Semtler + Consultants + Approved Client Copy
const site = {
  marka: "Maxwell Emlak",
  tamAd: "Maxwell Emlak Ofisi",
  sloganUst: "Caddebostan'dan Boğaz'a satılık ve kiralık daireler",
  kurumsalAciklama: "Bağdat Caddesi'nden Boğaz'a satılık ve kiralık gayrimenkul danışmanlığı.",
  yetkiBelgeNo: "3410330",
  telefon: "+905335673720",
  telefonGosterim: "+90 533 567 37 20",
  whatsapp: "905335673720",
  eposta: "info@maxwellemlak.com",
  adres: {
    sokak: "Ressam Vecihi Bereketoğlu Sok. Fardan Apt. No:7",
    mahalle: "Caddebostan",
    ilce: "Kadıköy",
    il: "İstanbul",
    postaKodu: "34728",
    lat: 40.9670975,
    lng: 29.0621515,
    pano: ["yd8F6zBeeAWyLlQ7nFxfxQ", 40.9673054, 29.0622462, 90],
    yolTarifiUrl: "https://www.google.com/maps/dir/?api=1&destination=40.9670975,29.0621515",
    earthUrl: "https://earth.google.com/web/@40.9670975,29.0621515,30a,450d,35y,20h,65t,0r"
  },
  sosyal: {
    instagram: "https://www.instagram.com/maxwellemlak",
    instagramKullanici: "@maxwellemlak",
    sahibinden: "https://maxwell.sahibinden.com/"
  },
  heroSlaytlar: [
    {
      id: "salon-adalar",
      pos: "22% 50%",
      etiket: "Caddebostan · Adalar manzarası",
      alt: "Caddebostan'da geniş camlı, deniz ve Adalar manzaralı aydınlık salon"
    },
    {
      id: "mutfak-adalar",
      pos: "50% 50%",
      etiket: "Caddebostan · Prens Adaları",
      alt: "Mermer zeminli modern mutfaktan Prens Adaları manzarası"
    },
    {
      id: "mutfak-saskinbakkal",
      pos: "55% 50%",
      etiket: "Şaşkınbakkal · Sahil hattı",
      alt: "Şaşkınbakkal'da deniz manzaralı ve doğal ışıklı yaşam alanı"
    }
  ],
  danismanlar: [
    {
      ad: "Serdar Yaşar Şapoğlu",
      unvan: "Kurucu Ortak · Sorumlu Emlak Danışmanı",
      telefon: "+905335673720",
      telefonGosterim: "+90 533 567 37 20",
      whatsapp: "905335673720",
      gorsel: "medya/danismanlar/serdar-yasar-sapoglu.webp"
    },
    {
      ad: "Esra Akyürek",
      unvan: "Gayrimenkul Danışmanı",
      telefon: "+905337120683",
      telefonGosterim: "+90 533 712 06 83",
      whatsapp: "905337120683",
      gorsel: "medya/danismanlar/esra-akyurek.webp"
    },
    {
      ad: "Halil İbrahim Sevilmiş",
      unvan: "Gayrimenkul Danışmanı",
      telefon: "+905424529017",
      telefonGosterim: "+90 542 452 90 17",
      whatsapp: "905424529017",
      gorsel: "medya/danismanlar/halil-ibrahim-sevilmis.webp"
    },
    {
      ad: "Güzin Saban Parmakerli",
      unvan: "Gayrimenkul Danışmanı",
      telefon: "+905541668300",
      telefonGosterim: "+90 554 166 83 00",
      whatsapp: "905541668300",
      gorsel: "medya/danismanlar/guzin-saban-parmakerli.webp"
    }
  ],
  semtler: [
    { ad: "Caddebostan", ilce: "Kadıköy", gorsel: ilanlar[40].kapak, lat: 40.966812, lng: 29.0628985, pano: ["bz-NmhTswtGxy_umfKBaAg", 40.9667195, 29.0630862] },
    { ad: "Erenköy", ilce: "Kadıköy", gorsel: ilanlar[0].kapak, lat: 40.972717, lng: 29.075435, pano: ["h9ayxMetP-0x9CgmtNuDdg", 40.9725805, 29.0753889] },
    { ad: "Göztepe", ilce: "Kadıköy", gorsel: ilanlar[9].kapak, lat: 40.977135, lng: 29.0626591, pano: ["qZf4q5AHXNlYogosRQRS8w", 40.9771041, 29.062607] },
    { ad: "Suadiye", ilce: "Kadıköy", gorsel: ilanlar[21].kapak, lat: 40.961024, lng: 29.0815731, pano: ["BAOfLAe6RoF2fnkOBtu8qQ", 40.961116, 29.0816229] },
    { ad: "Şaşkınbakkal", ilce: "Kadıköy", gorsel: ilanlar[11].kapak, lat: 40.9632503, lng: 29.0754434, pano: ["vWJg9xzWwuFLd76UqnH-Gw", 40.9631322, 29.0753786] },
    { ad: "Bostancı", ilce: "Kadıköy", gorsel: ilanlar[60].kapak, lat: 40.9586715, lng: 29.0957684, pano: ["w_L7BrBCyA9_WCHnHPP8lw", 40.9585894, 29.0958345] },
    { ad: "Moda", ilce: "Kadıköy", gorsel: ilanlar[24].kapak, lat: 40.9800072, lng: 29.0228307, pano: ["7bnsoXgAATQodPihD11dGQ", 40.979974, 29.0228233] },
    { ad: "Fenerbahçe", ilce: "Kadıköy", gorsel: ilanlar[6].kapak, lat: 40.9743681, lng: 29.043531, pano: ["6B4P91Di5kwF5rnxm35dfw", 40.9747842, 29.0435882] },
    { ad: "Feneryolu", ilce: "Kadıköy", gorsel: ilanlar[20].kapak, lat: 40.981984, lng: 29.0495271, pano: ["svekBwXkkJelSF4GahZQpQ", 40.982091, 29.0496366] },
    { ad: "Kozyatağı", ilce: "Kadıköy", gorsel: ilanlar[36].kapak, lat: 40.968839, lng: 29.095503, pano: ["J5EBxElQrtIvrVIlYK-elA", 40.9687586, 29.0956851] },
    { ad: "Büyükada", ilce: "Adalar", gorsel: ilanlar[12].kapak, lat: 40.8566794, lng: 29.1334629, pano: null },
    { ad: "Maltepe", ilce: "Maltepe", gorsel: ilanlar[43].kapak, lat: 40.9272049, lng: 29.140139, pano: ["3_Xmpzo5iGsQXCW797DrCw", 40.9268907, 29.1402819] },
    { ad: "Kadıköy", ilce: "Kadıköy", gorsel: "medya/hero/mutfak-adalar-960.webp", lat: 40.9903, lng: 29.0291, pano: null }
  ],
  hakkimizda: {
    paragraflar1: [
      "Gayrimenkul sektöründeki 10 yıllık deneyimimizi, 2021 senesinden beri, Caddebostan’da kendi ofis çatımız altında profesyonel hizmet anlayışıyla birleştiriyoruz. Özellikle Bağdat Caddesi ve çevresinde edindiğimiz güçlü saha tecrübesiyle, müşterilerimize güvenilir ve sonuç odaklı çözümler sunuyoruz.",
      "Aynı zamanda geçmişten gelen 35 yıllık inşaat tecrübemiz sayesinde, gayrimenkulü sadece alım-satım olarak değil; yapı kalitesi, proje süreçleri ve yatırım değeri açısından da değerlendiriyoruz. Bu birikim, müşterilerimize daha bilinçli ve kazançlı yatırım fırsatları sunmamızı sağlıyor."
    ],
    hizmetBaslik: "Ekibimizle sunduğumuz hizmetler:",
    hizmetler: [
      "Satılık ve kiralık gayrimenkul danışmanlığı",
      "Kentsel dönüşüm süreç yönetimi",
      "Yatırım danışmanlığı",
      "Tamamlanmış, yapım aşamasında ve yeni başlayacak projelerde daire satışı"
    ],
    paragraflar2: [
      "Ofisimiz, Ticaret Bakanlığı onaylı yetki belgesine (No: 3410330) sahiptir ve Emlakçılar Odası’na kayıtlıdır. Ayrıca Seviye 5 Emlak Danışmanlığı Yetki Belgesi ile sektördeki profesyonelliğimizi ve yetkinliğimizi resmi olarak belgelendirmiş bulunmaktayız.",
      "Amacımız; müşterilerimize sadece bir gayrimenkul değil, doğru yatırım ve güvenli bir gelecek imkânı sunabilmektir."
    ]
  },
  sss: [
    {
      soru: "Maxwell Emlak hangi bölgelerde hizmet veriyor?",
      cevap: "Caddebostan merkezli ofisimizle ağırlıklı olarak Bağdat Caddesi çevresinde (Caddebostan, Suadiye, Şaşkınbakkal, Erenköy, Göztepe, Fenerbahçe, Feneryolu, Bostancı, Kozyatağı ve Moda) çalışıyoruz. Portföyümüzde Boğaz hattı, Büyükada ve Maltepe'den seçkin ilanlar da bulunuyor."
    },
    {
      soru: "Satılık veya kiralık gayrimenkul arıyorum, nasıl başlamalıyım?",
      cevap: "İlanlar sayfamızdaki filtrelerle semt, oda sayısı, metrekare ve bütçeye göre tüm portföyü süzebilirsiniz. Aradığınız kriterleri WhatsApp'tan iletirseniz danışmanlarımız size uygun portföyleri ve yeni çıkacak daireleri doğrudan paylaşır."
    },
    {
      soru: "Evimi satmak veya kiraya vermek istiyorum, süreç nasıl işliyor?",
      cevap: "Mülkünüzü yerinde inceliyor, bölgedeki gerçekleşmiş satış ve kiralama verileriyle karşılaştırmalı değerleme raporu hazırlıyor; profesyonel fotoğraf çekiminin ardından sitemizde ve kurumsal ilan portallarında yayına alıyoruz."
    },
    {
      soru: "Ofisiniz nerede, nasıl ulaşabilirim?",
      cevap: "Ofisimiz Ressam Vecihi Bereketoğlu Sokak, Fardan Apartmanı No:7, Caddebostan, Kadıköy adresindedir. +90 533 567 37 20 numarasından arayabilir veya WhatsApp hattımızdan yazabilirsiniz."
    },
    {
      soru: "Yetki belgeniz ve kurumsal üyelikleriniz nelerdir?",
      cevap: "Ofisimiz Ticaret Bakanlığı Taşınmaz Ticareti Yetki Belgesi'ne (No: 3410330) ve Seviye 5 Sorumlu Emlak Danışmanlığı belgelerine sahiptir. Güncel portföyümüz web sitemizin yanı sıra sahibinden.com, hepsiemlak ve emlakjet kurumsal mağazalarımızda ve @maxwellemlak Instagram hesabımızda yayınlanmaktadır."
    }
  ]
};

fs.writeFileSync(path.join(repo, 'data', 'ilanlar.json'), JSON.stringify(ilanlar, null, 2), 'utf8');
fs.writeFileSync(path.join(repo, 'data', 'site.json'), JSON.stringify(site, null, 2), 'utf8');

// Verify statistics
const active = ilanlar.filter(x => ['Satılık', 'Projeden', 'Kiralık'].includes(x.durum));
const forSale = active.filter(x => x.durum === 'Satılık' || x.durum === 'Projeden');
const forRent = active.filter(x => x.durum === 'Kiralık');
const sold = ilanlar.filter(x => x.durum === 'Satıldı' || x.durum === 'Kiralandı');
console.log(`Saved data/ilanlar.json (${ilanlar.length} total):`);
console.log(`  Active: ${active.length} (For Sale incl. Projeden: ${forSale.length}, For Rent: ${forRent.length})`);
console.log(`  Sold/Rented Archive: ${sold.length}`);
console.log(`  Featured (oneCikan): ${ilanlar.filter(x => x.oneCikan).length}`);
console.log(`  Missing semt covers:`, site.semtler.filter(s => !s.gorsel));
