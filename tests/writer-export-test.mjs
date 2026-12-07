import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const script = await readFile(new URL('../assets/js/writer.js', import.meta.url), 'utf8');
const dom = new JSDOM(html, {url:'https://example.test/', runScripts:'outside-only'});
const w = dom.window;
w.TextEncoder = TextEncoder;
w.Blob = Blob;
w.structuredClone = structuredClone;
let exported;
w.URL.createObjectURL = blob => { exported = blob; return 'blob:test'; };
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function() {};
w.eval(script);
w.document.querySelector('#chapterTitle').value = 'Глава & первая';
w.document.querySelector('#chapterTitle').dispatchEvent(new w.Event('input'));
const editor = w.document.querySelector('#editor');
editor.innerHTML = '<p>Обычный <b>жирный</b> и <i>курсив</i>.</p><div><br></div><div>Второй абзац</div>';
editor.dispatchEvent(new w.Event('input'));
w.document.querySelector('#addChapter').click();
w.document.querySelector('#export').click();
assert.ok(exported);
const buffer = Buffer.from(await exported.arrayBuffer());
let offset = 0;
const files = {};
while (buffer.readUInt32LE(offset) === 0x04034b50) {
  const length = buffer.readUInt32LE(offset + 18), nameLength = buffer.readUInt16LE(offset + 26), extraLength = buffer.readUInt16LE(offset + 28);
  const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString();
  const start = offset + 30 + nameLength + extraLength;
  files[name] = buffer.subarray(start, start + length).toString();
  offset = start + length;
}
for (const name of ['[Content_Types].xml','_rels/.rels','word/document.xml','word/styles.xml','word/_rels/document.xml.rels','word/footer1.xml','word/settings.xml']) {
  assert.ok(files[name], name);
  const parsed = new w.DOMParser().parseFromString(files[name], 'application/xml');
  assert.equal(parsed.querySelector('parsererror'), null, name);
}
assert.match(files['word/document.xml'], /Глава 1\. Глава &amp; первая/);
assert.match(files['word/document.xml'], /Глава 2\./);
assert.match(files['word/document.xml'], /<w:b\/>/);
assert.match(files['word/document.xml'], /<w:i\/>/);
assert.match(files['word/document.xml'], /<w:p><\/w:p>/);
assert.match(files['word/document.xml'], /w:pgSz w:w="11906" w:h="16838"/);
assert.match(files['word/styles.xml'], /w:firstLine="709"/);
assert.match(files['word/styles.xml'], /w:pageBreakBefore/);
assert.match(files['word/styles.xml'], /w:line="360"/);
assert.match(files['word/footer1.xml'], /w:instr="PAGE"/);
assert.match(files['word/settings.xml'], /w:updateFields w:val="true"/);
assert.match(files['word/document.xml'], /Оглавление/);
assert.ok(files['word/document.xml'].includes('TOC \\o &quot;1-1&quot; \\h \\z \\u'));
assert.match(files['word/document.xml'], /w:hyperlink w:anchor="chapter1"/);
assert.match(files['word/document.xml'], /w:bookmarkStart w:id="2" w:name="chapter2"/);
assert.ok(files['word/document.xml'].indexOf('Оглавление') < files['word/document.xml'].indexOf('w:pStyle w:val="Heading1"'));
assert.equal((files['word/document.xml'].match(/w:hyperlink w:anchor=/g)||[]).length, 4);
console.log('DOCX export checks passed');
w.close();
