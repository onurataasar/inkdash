// The installer picks the language of Windows by itself, but electron-builder has
// most of its own sentences for it not in Turkish. This adds them to its lists.
import { readFileSync, writeFileSync } from 'node:fs';

const TURKISH = {
  'messages.yml': {
    win7Required: 'Windows 7 veya daha yenisi gerekiyor',
    x64WinRequired: '64 bit Windows gerekiyor',
    appRunning: '${PRODUCT_NAME} çalışıyor.\nKapatmak için Tamam’a tıklayın.\nKapanmazsa elle kapatmayı deneyin.',
    installing: 'Kuruluyor, lütfen bekleyin...',
    areYouSureToUninstall: '${PRODUCT_NAME} uygulamasını kaldırmak istediğinizden emin misiniz?',
    decompressionFailed: 'Dosyalar açılamadı. Lütfen kurulumu yeniden çalıştırın.',
    uninstallFailed: 'Eski uygulama dosyaları kaldırılamadı. Lütfen kurulumu yeniden çalıştırın.',
    appClosing: '${PRODUCT_NAME} kapatılıyor...',
  },
  'assistedMessages.yml': {
    chooseInstallationOptions: 'Kurulum Seçenekleri',
    chooseUninstallationOptions: 'Kaldırma Seçenekleri',
    whichInstallationShouldBeRemoved: 'Hangi kurulum kaldırılsın?',
    whoShouldThisApplicationBeInstalledFor: 'Bu uygulama kimin için kurulsun?',
    selectUserMode: 'Uygulamayı tüm kullanıcılar için mi yoksa yalnızca kendiniz için mi kuracağınızı seçin',
    whichInstallationRemove: 'Bu uygulama hem tüm kullanıcılar için hem de yalnızca sizin için kurulu.\nHangisini kaldırmak istiyorsunuz?',
    freshInstallForAll: 'Tüm kullanıcılar için yeni kurulum. (Yönetici izni istenir)',
    freshInstallForCurrent: 'Yalnızca bu kullanıcı için yeni kurulum.',
    onlyForMe: 'Yalnızca &benim için',
    forAll: 'Bu bilgisayarı kullanan herkes için (&tüm kullanıcılar)',
    loginWithAdminAccount: 'Devam etmek için yönetici grubundan bir hesapla oturum açmanız gerekiyor...',
    perUserInstallExists: 'Bu kullanıcı için zaten bir kurulum var.',
    perUserInstall: 'Bu kullanıcı için bir kurulum var.',
    perMachineInstallExists: 'Tüm kullanıcılar için zaten bir kurulum var.',
    perMachineInstall: 'Tüm kullanıcılar için bir kurulum var.',
    reinstallUpgrade: 'Yeniden kurulacak veya yükseltilecek.',
    uninstall: 'Kaldırılacak.',
  },
};
for (const [name, texts] of Object.entries(TURKISH)) {
  const file = `node_modules/app-builder-lib/templates/nsis/${name}`;
  let list = readFileSync(file, 'utf8');
  for (const [key, text] of Object.entries(texts)) {
    const at = list.match(new RegExp(`^${key}:\\r?\\n`, 'm'));
    if (!at) { console.warn(`The installer no longer has the text ${key}`); continue; }
    const from = at.index + at[0].length, rest = list.slice(from), next = rest.search(/^\S/m);
    if (/^ {2}tr:/m.test(next < 0 ? rest : rest.slice(0, next))) continue;
    list = `${list.slice(0, from)}  tr: ${JSON.stringify(text)}\n${rest}`;
  }
  writeFileSync(file, list);
}
