// @vitest-environment jsdom
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { parseEpub } from '../src/core/epub';

async function make(files: Record<string, string>) {
  const z = new JSZip();
  z.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>');
  for (const [k, v] of Object.entries(files)) z.file(k, v);
  return z.generateAsync({ type: 'uint8array' });
}
const OPF = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>
<dc:title>Küçük Kitap</dc:title><dc:creator>A. Yazar</dc:creator><dc:language>tr</dc:language></metadata><manifest>
<item id="a" href="text/a%20b.xhtml" media-type="application/xhtml+xml"/><item id="p" href="img/p.png" media-type="image/png"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="ncx"><itemref idref="a"/></spine></package>`;
const NCX = `<ncx><navMap><navPoint><navLabel><text>Two</text></navLabel><content src="text/a%20b.xhtml#two"/></navPoint></navMap></ncx>`;

it('reads text, marks, images and contents, and drops scripts', async () => {
  const data = await make({
    'OPS/book.opf': OPF, 'OPS/toc.ncx': NCX, 'OPS/img/p.png': 'x',
    'OPS/text/a b.xhtml': `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>One</h1><p>Some <em>nice</em>
      text.<sup><a href="#n">3</a></sup></p><script>bad()</script><div><img src="../img/p.png"/></div><h2 id="two">Two</h2><p>End.</p></body></html>`,
  });
  const b = await parseEpub(data, 'x.epub');
  expect(b).toMatchObject({ title: 'Küçük Kitap', author: 'A. Yazar', lang: 'tr' });
  expect(b.content.sections[0].blocks).toEqual([
    { k: 'h1', t: 'One' }, { k: 'p', t: 'Some nice text.3', m: [[5, 9, 'i'], [15, 16, 's']] },
    { k: 'img', t: '', src: 'i0.png' }, { k: 'h2', t: 'Two' }, { k: 'p', t: 'End.' },
  ]);
  expect(b.content.toc).toEqual([{ title: 'Two', depth: 0, word: 4 }]);
  expect(b.assets.map((a) => a.name)).toEqual(['i0.png']);
});
it('explains copy protection', async () => {
  const data = await make({ 'OPS/book.opf': OPF, 'META-INF/encryption.xml': '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>' });
  await expect(parseEpub(data, 'x.epub')).rejects.toThrow(/DRM/);
});
