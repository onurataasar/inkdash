// Windows only. Installs the Microsoft Store package on top of a library of the
// normal copy and checks: the updater is off, both libraries are safe, Windows
// opens books with it, and what is left after it is uninstalled.
// Usage: node scripts/store-test.mjs <folder with the .appx>. Needs an administrator.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const dir = path.resolve(process.argv[2]);
const built = path.join(dir, readdirSync(dir).find((f) => f.endsWith('.appx')));
const work = mkdtempSync(path.join(tmpdir(), 'inkdash-store-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// PowerShell 7, which runs the build, would hand its own modules to this older one.
const { PSModulePath: _, ...env } = process.env;
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; ${command}`], { encoding: 'utf8', timeout: 180000, env }).trim();
const check = (ok, text) => { if (!ok) throw new Error(`Failed: ${text}`); console.log('OK:', text); };
const stop = async () => { powershell('Stop-Process -Name Inkdash -Force -ErrorAction SilentlyContinue'); await sleep(2000); };

// The Store signs the real package. To install it here, a copy gets a throwaway certificate.
const appx = path.join(work, 'inkdash.appx');
copyFileSync(built, appx);
console.log(powershell(`
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead('${appx}')
  $entry = $zip.Entries | Where-Object FullName -eq 'AppxManifest.xml'
  $reader = New-Object IO.StreamReader($entry.Open()); [xml]$manifest = $reader.ReadToEnd(); $reader.Close(); $zip.Dispose()
  $cert = New-SelfSignedCertificate -Type Custom -Subject $manifest.Package.Identity.Publisher -KeyUsage DigitalSignature -CertStoreLocation Cert:\\CurrentUser\\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
  Export-Certificate -Cert $cert -FilePath '${work}\\test.cer' | Out-Null
  Import-Certificate -FilePath '${work}\\test.cer' -CertStoreLocation Cert:\\LocalMachine\\TrustedPeople | Out-Null
  $signtool = Get-ChildItem 'C:\\Program Files (x86)\\Windows Kits\\10\\bin\\*\\x64\\signtool.exe' | Sort-Object FullName | Select-Object -Last 1
  & $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint '${appx}'
`));

// A book that the normal copy has in its library.
const real = path.join(process.env.APPDATA, 'inkdash', 'profiles', 'local', 'books');
const booksIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((n) => /^[a-f0-9]{64}$/.test(n)) : []);
const before = booksIn(real);
check(before.length > 0, `the normal copy left ${before.length} book(s) in its library`);

powershell(`Add-AppxPackage -Path '${appx}'`);
const [family, where, version] = powershell("$p = Get-AppxPackage | Where-Object { $_.Name -like '*Inkdash*' }; $p.PackageFamilyName; $p.InstallLocation; $p.Version").split(/\r?\n/);
console.log('Installed', family, version, 'in', where);

// Starts it the way the Start menu does, or by opening a file with it.
const start = (file) => powershell(`
  Add-Type -TypeDefinition @'
  using System; using System.Runtime.InteropServices;
  [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IManager {
    int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int options, out uint pid);
    int ActivateForFile([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr items, [MarshalAs(UnmanagedType.LPWStr)] string verb, out uint pid);
  }
  [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] class Manager { }
  public static class Start {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)] static extern void SHCreateItemFromParsingName(string path, IntPtr bind, ref Guid id, out IntPtr item);
    [DllImport("shell32.dll", PreserveSig = false)] static extern void SHCreateShellItemArrayFromShellItem(IntPtr item, ref Guid id, out IntPtr items);
    public static uint App(string id, string args) { uint pid; Marshal.ThrowExceptionForHR(((IManager)new Manager()).ActivateApplication(id, args, 0, out pid)); return pid; }
    public static uint File(string id, string path) {
      var one = new Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"); var many = new Guid("b63ea76d-1f85-456f-a19c-48159efa858b");
      IntPtr item, items; uint pid;
      SHCreateItemFromParsingName(path, IntPtr.Zero, ref one, out item); SHCreateShellItemArrayFromShellItem(item, ref many, out items);
      Marshal.ThrowExceptionForHR(((IManager)new Manager()).ActivateForFile(id, items, "open", out pid)); return pid;
    }
  }
'@
  ${file ? `[Start]::File('${family}!Inkdash', '${file}')` : `[Start]::App('${family}!Inkdash', '--remote-debugging-port=9333')`}`);

const open = async () => {
  start();
  for (let i = 0; ; i++) {
    try {
      const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
      const page = browser.contexts()[0]?.pages()[0];
      if (page) { page.setDefaultTimeout(30000); return { browser, page }; }
      await browser.close();
    } catch { /* Still starting. */ }
    if (i > 30) throw new Error('The Store copy did not start');
    await sleep(1000);
  }
};

const book = path.join(work, 'from-store.txt');
writeFileSync(book, 'Six seven eight nine ten.\n');
const opened = path.join(work, 'double-click.epub.txt');
writeFileSync(opened, 'Opened from Windows.\n');

{
  const { browser, page } = await open();
  await page.getByRole('button', { name: 'Open sample' }).waitFor();
  check(true, 'it starts and shows the library of the normal copy');
  check(await page.evaluate(() => window.desktop.updatesItself) === false, 'its own updater is off');
  await page.setInputFiles('[data-testid=files]', book);
  await page.getByRole('button', { name: 'Open from-store' }).waitFor();
  start(opened);
  await page.getByText('double-click.epub', { exact: false }).first().waitFor();
  check(true, 'Windows opens a file with it');
  await sleep(2000);
  // Write to a book that came from the normal copy.
  await page.evaluate(async () => { const b = (await window.store.list()).find((x) => x.title === 'sample'); await window.store.update(b.id, { position: 3 }); });
  await browser.close();
  await stop();
}
{
  const { browser, page } = await open();
  const seen = await page.evaluate(async () => (await window.store.list()).map((b) => `${b.title}@${b.position}`).sort());
  console.log('After a restart:', seen.join(', '));
  check(seen.includes('sample@3') && seen.some((t) => t.startsWith('from-store')), 'books and places are kept after a restart');
  await browser.close();
  await stop();
}

const own = path.join(process.env.LOCALAPPDATA, 'Packages', family);
const list = (folder) => powershell(`Get-ChildItem -Recurse -File '${folder}' -ErrorAction SilentlyContinue | ForEach-Object FullName`).split(/\r?\n/).filter((f) => /profiles/.test(f));
console.log('Its private files:\n ' + list(own).join('\n '));
console.log('Books in the real folder:', booksIn(real).length, 'was', before.length);

powershell(`Get-AppxPackage | Where-Object PackageFamilyName -eq '${family}' | Remove-AppxPackage`);
await sleep(2000);
const after = booksIn(real);
check(!existsSync(path.join(own, 'LocalCache')), 'uninstalling removes its private files');
check(before.every((b) => after.includes(b)), 'the library of the normal copy is still there');
console.log('Books left after uninstalling:', after.length);
for (const b of before) console.log(powershell(`Get-ChildItem '${path.join(real, b)}' | ForEach-Object { "$($_.Name) $($_.Length)" }; (Get-Content '${path.join(real, b, 'meta.json')}' -Raw)`));
rmSync(work, { recursive: true, force: true });
process.exit(0);
