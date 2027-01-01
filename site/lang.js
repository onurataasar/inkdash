// The languages of the page. English is the text in index.html; every other
// language lists that text on the left and its translation on the right.
// To add one, copy the "tr" block. The browser console names any text that is missing.
const LANGS = {
  en: { name: 'English' },
  tr: {
    name: 'Türkçe',
    pictures: true, // has its own screenshots, img/*-tr.webp
    text: {
      'Inkdash ebook reader': 'Inkdash e-kitap okuyucu',
      'A free, open source ebook reader for Windows. Read EPUB, PDF and TXT books one to three words at a time, or as pages that turn.':
        'Windows için ücretsiz, açık kaynaklı e-kitap okuyucu. EPUB, PDF ve TXT kitaplarını birer, ikişer, üçer kelime ya da çevrilen sayfalar halinde oku.',
      'Skip the demo': 'Denemeyi atla', 'Main': 'Ana menü', 'Language': 'Dil',
      'Pages': 'Sayfalar', 'Library': 'Kitaplık', 'Download': 'İndir',

      'Try fast mode': 'Hızlı modu dene',
      'Inkdash shows your book one word at a time, always in the same spot. Your eyes can stay where they are. Long words stay a little longer, and there is a short rest at every comma and full stop. Pick the speed you like, or show two or three words together. Lost the thread? Pause, click any word down here, and read on from there.':
        'Inkdash kitabını kelime kelime, hep aynı noktada gösterir. Gözlerin olduğu yerde kalabilir. Uzun kelimeler ekranda biraz daha uzun durur, her virgülde ve noktada kısa bir mola vardır. Hızını kendin seç, istersen iki üç kelimeyi birlikte göster. İpin ucunu mu kaçırdın? Durdur, buradaki herhangi bir kelimeye tıkla ve oradan devam et.',
      'Words at once': 'Aynı anda gösterilen kelime', '1 word': '1 kelime', '2 words': '2 kelime', '3 words': '3 kelime',
      'Back one sentence': 'Bir cümle geri', 'Forward one sentence': 'Bir cümle ileri', 'Play': 'Oynat', 'Pause': 'Duraklat',
      'Colour': 'Renk', 'One letter': 'Tek harf', 'Every word': 'Her kelime',
      'Slower': 'Daha yavaş', 'Faster': 'Daha hızlı', 'words a minute': 'kelime/dakika',

      'Keep your eyes still and let the book move': 'Gözlerin dursun, kitap aksın',
      'Inkdash is a free ebook reader for Windows. Open an EPUB, PDF or TXT file and read it a few words at a time, or as ordinary pages.':
        'Inkdash, Windows için ücretsiz bir e-kitap okuyucu. EPUB, PDF ya da TXT dosyanı aç, ister birkaç kelimelik parçalarla ister normal sayfalar halinde oku.',
      'Download for Windows': 'Windows için indir',
      'Windows 10 or 11, 123 MB': 'Windows 10 veya 11, 123 MB',

      'Coming soon to the Microsoft Store, Mac, iPhone, iPad and Android.': 'Yakında Microsoft Store’da, Mac, iPhone, iPad ve Android’de.', 'Coming soon': 'Yakında',

      'Press M and it is a book again': 'M tuşuna bas, yine kitap olsun',
      'Fast mode and pages share one place, so you can switch in the middle of a sentence. Pages turn like paper, or change at once if you prefer. PDFs can also show their original pages.':
        'Hızlı mod ve sayfalar aynı yeri paylaşır, yani cümlenin ortasında bile geçiş yapabilirsin. Sayfalar kâğıt gibi çevrilir, istersen animasyonsuz da değişir. PDF’leri özgün sayfalarıyla da görebilirsin.',
      'Inkdash showing chapter two of Alice\'s Adventures in Wonderland as an open book, with the current sentence highlighted and a small map of the book at the side':
        'Inkdash’te açık bir kitap gibi görünen Alice Harikalar Diyarında’nın İngilizce ikinci bölümü, okunan cümle işaretli, yanda kitabın küçük haritası',
      'Theme': 'Tema', 'Five themes come with the app. Try them on this page:': 'Uygulamada beş tema var. Bu sayfada dene:',
      'Press': 'Baskı', 'Marker': 'Fosforlu', 'Paper': 'Kâğıt', 'Night': 'Gece',

      'It slows down when the book gets hard': 'Kitap zorlaşınca yavaşlar',
      'Inkdash compares every sentence with the rest of the same book. Hard ones get more time and easy ones less, while the average stays at the speed you chose.':
        'Inkdash her cümleyi aynı kitabın geri kalanıyla karşılaştırır. Zor cümlelere daha çok, kolaylara daha az süre verir, ortalama ise seçtiğin hızda kalır.',
      'Time per word in two sentences from Alice’s Adventures in Wonderland': 'Alice Harikalar Diyarında’nın İngilizce metninden iki cümlede kelime başına süre',
      'About a fifth less than average': 'Ortalamadan yaklaşık beşte bir az', 'About a third more than average': 'Ortalamadan yaklaşık üçte bir fazla',
      'Pause and the page opens': 'Durdurunca sayfa açılır', 'You land on the sentence you were reading, marked on the page. Press play and it starts that sentence again.':
        'Okuduğun cümle sayfada işaretli olarak karşına çıkar. Oynata bastığında aynı cümlenin başından devam eder.',
      'A map of the whole book': 'Bütün kitabın haritası', 'The book in miniature runs down the side. Click or drag on it to go anywhere.': 'Kitabın minyatürü yan tarafta durur. Tıkla ya da sürükle, istediğin yere git.',
      'Read with an Xbox controller': 'Xbox kumandasıyla oku', 'Hold the right trigger to read. The harder you press, the faster the words come.': 'Okumak için sağ tetiği basılı tut. Ne kadar sert basarsan kelimeler o kadar hızlı gelir.',

      'Stay in the book': 'Kitaptan kopma',
      'Sounds to read by': 'Okurken ortam sesleri', 'Rain, a fireplace, a café, waves, wind or soft noise. Play one or mix two. They fade out when you stop reading.':
        'Yağmur, şömine, kafe, dalgalar, rüzgâr ya da yumuşak uğultu. Birini çal ya da ikisini karıştır. Okumayı bırakınca yavaşça susarlar.',
      'Look up a word': 'Kelimenin anlamına bak', 'Select a word or a name to see what Wiktionary and Wikipedia say about it. The answer comes in the language of your app when there is one, so with Inkdash in Turkish, an English word gets its Turkish meaning.':
        'Bir kelime ya da isim seç, Vikisözlük ve Vikipedi’de onun hakkında yazanları gör. Varsa yanıt uygulamanın diliyle gelir: Inkdash Türkçeyken İngilizce bir kelimenin Türkçe anlamını görürsün.',
      'The ambient sounds panel, with rain and a fireplace mixed': 'Ortam sesleri paneli, yağmur ve şömine birlikte açık',
      'A selected word on a page, with buttons to look it up or search the web': 'Sayfada seçilmiş bir kelime, üstünde anlamına bakma ve web’de arama düğmeleri',

      'A library that fills itself': 'Kendi kendine dolan bir kitaplık',
      'Your own files': 'Kendi dosyaların', 'Add EPUB, PDF and TXT files, or open one from Windows with a double-click.': 'EPUB, PDF ve TXT dosyalarını ekle ya da Windows’ta çift tıklayarak aç.',
      'A folder it watches': 'İzlenen klasör', 'Pick a folder, and any book you save there shows up in the library.': 'Bir klasör seç, oraya kaydettiğin her kitap kitaplığına gelsin.',
      'Free classics': 'Ücretsiz klasikler', 'Search more than 75,000 free books from Project Gutenberg and add them in one click.': 'Project Gutenberg’deki 75.000’den fazla ücretsiz kitapta ara, tek tıkla ekle. Çoğu İngilizce.',
      'The Inkdash library with the current book on top, and two rows of covers showing progress and time left':
        'Inkdash kitaplığı: üstte okunan kitap, altında ilerlemeyi ve kalan süreyi gösteren iki sıra kapak',
      'Inkdash comes without books, and the covers in this picture are our own designs.': 'Inkdash kitapsız gelir; bu resimdeki kapakları biz tasarladık.',

      'Made for whole books': 'Koca kitaplar için',
      'See what is left': 'Ne kadar kaldığını gör', 'Time left in the chapter and in the book, at your speed.': 'Bölümün ve kitabın bitmesine kalan süre, senin hızınla.',
      'Keep what you like': 'Beğendiğini sakla', 'Save sentences and bookmarks, and find them all in one place later.': 'Cümleleri kaydet, yer imi koy, sonra hepsini tek yerde bul.',
      'Find a passage': 'Aradığını bul', 'Search inside a book, jump to a match, and go back to where you were.': 'Kitabın içinde ara, sonuca git, sonra kaldığın yere dön.',
      'Follow the notes': 'Dipnotlara bak', 'Links and footnotes work. Notes open in place, without losing your page.': 'Bağlantılar ve dipnotlar çalışır. Notlar olduğun yerde açılır, sayfan kaybolmaz.',
      'Choose your font': 'Yazı tipini seç', 'Eight reading fonts, including OpenDyslexic, or any font on your computer.': 'OpenDyslexic dahil sekiz yazı tipi ya da bilgisayarındaki herhangi biri.',
      'English and Turkish': 'Türkçe ve İngilizce', 'The menus and the installer come in both. The app starts in the language of your computer.': 'Menüler ve kurulum iki dilde de var. Uygulama bilgisayarının dilinde açılır.',
      'Watch it add up': 'Okudukların biriksin', 'Words read, average speed and reading streaks.': 'Okunan kelimeler, ortalama hız ve üst üste okuduğun günler.',

      'Keys to know': 'İşe yarar tuşlar', 'Play or pause': 'Oynat ya da duraklat', 'Back or forward one sentence': 'Bir cümle geri ya da ileri',
      'Faster or slower': 'Daha hızlı ya da yavaş', 'Word by word, at your own pace': 'Kelime kelime, kendi temponda',
      'Switch between fast mode and pages': 'Hızlı mod ile sayfalar arasında geç', 'Save the sentence': 'Cümleyi kaydet', 'Bookmark this spot': 'Buraya yer imi koy', 'Look up the word': 'Kelimenin anlamına bak', 'Ambient sounds on or off': 'Ortam seslerini aç ya da kapat', 'Show or hide the map of the book': 'Kitap haritasını göster ya da gizle', 'Full screen': 'Tam ekran',

      'What you read stays on your computer': 'Okudukların bilgisayarında kalır',
      'There is no account and nothing to sign in to. Your books, your place in them and your stats are kept on your own PC.':
        'Hesap yok, giriş yapmak yok. Kitapların, kaldığın yer ve istatistiklerin kendi bilgisayarında durur.',
      'When it goes online': 'Ne zaman internete bağlanır?',
      'To ask GitHub whether there is a newer version, which you can turn off, to fetch lists, covers and books when you open Free books, and to look up a word when you ask for it.':
        'Yeni sürüm olup olmadığını GitHub’a sormak için (kapatabilirsin), ücretsiz kitaplar bölümünü açtığında listeleri, kapakları ve kitapları getirmek için, bir de istediğinde bir kelimenin anlamına bakmak için.',
      'What it cannot open': 'Neleri açamaz?',
      'Copy-protected (DRM) books. Scanned PDFs with no text in them open as pages only, without fast mode.':
        'Kopya korumalı (DRM) kitapları. İçinde metin olmayan taranmış PDF’ler hızlı mod olmadan, yalnızca sayfa olarak açılır.',
      'Check for yourself': 'Kendin bak',
      'All of the code is': 'Kodun tamamı', 'on GitHub': 'GitHub’da',
      ', under the AGPL licence. Bug reports and pull requests are welcome.': ', AGPL lisansıyla açık. Hata bildirimlerini ve katkıları bekleriz.',

      'Free to download': 'Ücretsiz indir',
      'Version 1.0.0, for 64-bit Windows 10 or 11, 123 MB.': 'Sürüm 1.0.0, 64 bit Windows 10 veya 11 için, 123 MB.', 'All versions': 'Tüm sürümler',
      'Inkdash is on its way to the Microsoft Store. Until it is there, this installer from GitHub is the one to use.': 'Inkdash yakında Microsoft Store’da. O zamana kadar GitHub’daki bu kurulum dosyasını kullan.',
      'Mac, iPhone and iPad': 'Mac, iPhone ve iPad',
      'Windows may show a blue “Windows protected your PC” warning, because the installer is not signed yet. If you downloaded it from here, choose “More info”, then “Run anyway”.':
        'Kurulum dosyası henüz imzalı olmadığı için Windows mavi bir “Windows kişisel bilgisayarınızı korudu” uyarısı gösterebilir. Dosyayı buradan indirdiysen “Ek bilgi”ye, sonra “Yine de çalıştır”a tıkla.',
      'After that, Inkdash updates itself.': 'Bundan sonra Inkdash kendini günceller.',
      'Footer': 'Alt menü', 'Source code': 'Kaynak kod', 'Report a problem': 'Sorun bildir', 'Privacy': 'Gizlilik', 'Licence': 'Lisans', 'Made by Onur Ata Asar': 'Yapan: Onur Ata Asar',
    },
  },
};
