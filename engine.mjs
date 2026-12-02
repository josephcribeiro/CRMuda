import {identifyDocument} from './filename.mjs';
const oldNumber = '3306093';
const newNumber = '1425432';
const labeled = /(?<![\p{L}\p{N}_])CRM(?:RJ)?(?:[\s:.-]+)3306093(?![\p{L}\p{N}_])/giu;
const labelOnly = /^(?:CRM|CRMRJ)[\s:.-]*$/i;
const numberOnly = /^\s*3306093\s*$/;
const rawNumber = /(?<![\p{L}\p{N}_])3306093(?![\p{L}\p{N}_])/gu;

function nextTo(label, number, items) {
  const [a,b,c,d,x,y] = label.transform;
  const [aa,bb,cc,dd,xx,yy] = number.transform;
  const size = Math.hypot(a,b);
  if (!size || [a-aa,b-bb,c-cc,d-dd].some(v => Math.abs(v) > .2)) return false;
  const along = ((xx-x)*a + (yy-y)*b)/size;
  const across = ((yy-y)*a - (xx-x)*b)/size;
  const gap = along - label.width;
  if (Math.abs(across) > .5 || gap < -.5 || gap > size*4) return false;
  return !items.some(item => {
    if (item === label || item === number || !item.str.trim()) return false;
    const [, , , , ix, iy] = item.transform;
    const position = ((ix-x)*a + (iy-y)*b)/size;
    const baseline = ((iy-y)*a - (ix-x)*b)/size;
    return Math.abs(baseline) <= .5 && position > label.width-.1 && position < along-.1;
  });
}

async function readPages(bytes, getDocument, options) {
  const doc = await getDocument({...options, data: bytes.slice(), isEvalSupported: false, stopAtErrors: true}).promise;
  try {
    const pages = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent({disableNormalization: true});
      pages.push(content.items);
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}

function expectedChanges(pages) {
  return pages.map(items => items.map(item => {
    const direct = item.str.replace(labeled, text => text.slice(0,-7)+newNumber);
    if (direct !== item.str) return direct;
    if (numberOnly.test(item.str) && items.some(label =>
      labelOnly.test(label.str.trim()) && nextTo(label,item,items))) {
      return item.str.replace(oldNumber,newNumber);
    }
    return item.str;
  }));
}

function sameGeometry(a,b) {
  const near = (x,y) => Math.abs(x-y) < .001;
  return b && a.dir === b.dir && a.hasEOL === b.hasEOL &&
    near(a.width,b.width) && near(a.height,b.height) &&
    a.transform.every((value,i) => near(value,b.transform[i]));
}

export async function correctPDF(bytes, lib, getDocument, options = {}) {
  const {PDFDocument, PDFName, PDFDict, PDFRawStream, PDFRef, decodePDFRawStream} = lib;
  const doc = await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});
  const ctx = doc.context;
  const name = PDFName.of;
  const objects = ctx.enumerateIndirectObjects();
  if (doc.catalog.has(name('Perms')) || objects.some(([,object]) => object instanceof PDFDict &&
    (object.has(name('ByteRange')) || object.get(name('FT')) === name('Sig')))) {
    throw new Error('PDF com assinatura ou restrição de edição.');
  }
  const original = await readPages(bytes,getDocument,options);
  const expected = expectedChanges(original);
  const count = expected.reduce((sum,page,p) => sum + page.reduce((total,str,i) =>
    total + (str === original[p][i].str ? 0 : [...str.matchAll(/1425432/g)].length -
      [...original[p][i].str.matchAll(/1425432/g)].length),0),0);
  if (!count) {
    throw new Error(original.some(page => page.some(item => item.str.trim()))
      ? 'Nenhum CRM ou CRMRJ elegível encontrado.' : 'PDF sem texto selecionável.');
  }

  const contents = new Set();
  for (const page of doc.getPages()) {
    const entry = page.node.get(name('Contents'));
    const resolved = ctx.lookup(entry);
    if (resolved instanceof lib.PDFArray) {
      for (const ref of resolved.asArray()) contents.add(ref);
    } else {
      contents.add(entry);
    }
  }

  const streams = [];
  for (const ref of contents) {
    if (!(ref instanceof PDFRef)) continue;
    const stream = ctx.lookup(ref);
    if (!(stream instanceof PDFRawStream)) continue;
    const decoded = decodePDFRawStream(stream).decode();
    // Latin-1 keeps one JavaScript code unit per byte.
    let source = '';
    for (let i=0; i<decoded.length; i+=8192) {
      source += String.fromCharCode(...decoded.subarray(i,i+8192));
    }
    const offsets = [];
    // Only consider literal string operands of the PDF text-showing operator.
    for (const match of source.matchAll(/\(([^()\\]*)\)\s*Tj(?=[\s%]|$)/g)) {
      for (const digit of match[1].matchAll(rawNumber)) {
        offsets.push(match.index+1+digit.index);
      }
    }
    if (offsets.length) streams.push({ref,stream,decoded,offsets});
  }

  const replacement = new TextEncoder().encode(newNumber);
  async function build(selection) {
    for (const record of streams) {
      ctx.assign(record.ref, record.stream);
      const offsets = selection.get(record);
      if (!offsets?.length) continue;
      const data = record.decoded.slice();
      for (const offset of offsets) data.set(replacement,offset);
      const dict = record.stream.dict.clone(ctx);
      dict.delete(name('Length'));
      dict.delete(name('Filter'));
      dict.delete(name('DecodeParms'));
      ctx.assign(record.ref,ctx.flateStream(data,dict));
    }
    const candidate = await doc.save({addDefaultPage:false,updateFieldAppearances:false});
    return {candidate,pages:await readPages(candidate,getDocument,options)};
  }

  function matches(pages, target) {
    return pages.length === original.length && pages.every((page,p) =>
      page.length === original[p].length && page.every((item,i) =>
        item.str === target[p][i] && sameGeometry(original[p][i],item)));
  }

  const all = new Map(streams.map(record => [record,record.offsets]));
  if (streams.reduce((total,record) => total + record.offsets.length,0) === count) {
    const result = await build(all);
    if (matches(result.pages,expected)) return {bytes:result.candidate,count,document:identifyDocument(original)};
  }

  // A page may also contain the same number in an unrelated part of the text.
  const selected = new Map();
  for (const record of streams) {
    for (const offset of record.offsets) {
      const result = await build(new Map([[record,[offset]]]));
      const isRelevant = result.pages.some((page,p) =>
        page.some((item,i) => item.str === expected[p]?.[i] && item.str !== original[p]?.[i]?.str));
      if (isRelevant) selected.set(record,[...(selected.get(record) ?? []),offset]);
    }
  }
  if (selected.size) {
    const result = await build(selected);
    if (matches(result.pages,expected)) return {bytes:result.candidate,count,document:identifyDocument(original)};
  }
  throw new Error('O formato do PDF impediu a verificação da troca.');
}
