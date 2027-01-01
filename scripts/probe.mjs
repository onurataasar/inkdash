import { execFileSync } from 'node:child_process'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module';
import { _electron } from 'playwright-core';
const dir = mkdtempSync(path.join(tmpdir(), 'ink-')), book = path.join(dir, 'sample.txt'); writeFileSync(book, `Chapter 1\n\n${'One two three. '.repeat(400)}\n`);
const app = await _electron.launch({ executablePath: createRequire(import.meta.url)('electron'), args: ['.'], env: { ...process.env, INKDASH_NO_UPDATE: '1', INKDASH_DATA_DIR: path.join(dir, 'd') } });
const page = await app.firstWindow(); await page.locator('.libbar').waitFor();
const look = (name) => {
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object System.Drawing.Bitmap 140,60; $g=[System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($s.Width-140,0,0,0,$b.Size); for($y=18;$y -lt 42;$y+=1){ $l=''; for($x=0;$x -lt 140;$x+=1){ $c=$b.GetPixel($x,$y); $v=($c.R+$c.G+$c.B)/3; if($v -gt 130){$l+='#'}else{$l+='.'} }; $l }; "screen " + $s.Width + " corner " + $b.GetPixel(2,2).ToString()`], { encoding: 'utf8' });
  console.log(name + '\n' + out);
};
const win = (c) => app.evaluate(({ BrowserWindow }, c) => new Function('w', c)(BrowserWindow.getAllWindows()[0]), c);
await page.setInputFiles('[data-testid=files]', book); await page.locator('.grid .bare').first().click(); await page.locator('.bar-top').waitFor();
await win('w.maximize(); w.focus()'); await page.waitForTimeout(1000);
await page.addStyleTag({ content: '.bar-top { opacity: 0 !important }' });
look('MAXIMIZED');
await page.evaluate(() => document.querySelector('[data-do=full]').click()).catch(() => {});
await page.waitForTimeout(500);
if (!await page.evaluate(() => !!document.fullscreenElement)) await page.locator('[data-do=full]').click({ force: true });
await page.waitForTimeout(5000); console.log('full', await page.evaluate(() => [!!document.fullscreenElement, navigator.windowControlsOverlay.visible, innerWidth, innerHeight])); look('FULL SCREEN');
await app.close();
