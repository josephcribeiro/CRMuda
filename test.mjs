import assert from 'node:assert/strict';
import * as lib from 'pdf-lib';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {correctPDF} from './engine.mjs';

const original = await lib.PDFDocument.create();
const page = original.addPage();
const font = await original.embedFont(lib.StandardFonts.Helvetica);
const lines = ['CRM 3306093','CRMRJ: 3306093','ID 3306093','CRM 33060930','CRM 13306093'];
for (const [i,line] of lines.entries()) {
  page.drawText(line,{font,x:30,y:700-i*30,size:12});
}
// Insert literal operands since drawText emits hexadecimal operands.
const ref = page.node.Contents().get(0);
const stream = original.context.lookup(ref);
const source = stream.getUnencodedContents().reduce((str,byte) => str+String.fromCharCode(byte),'');
original.context.assign(ref,original.context.flateStream(source.replace(/<([\dA-F]+)> Tj/g,
  (_,hex) => '('+Buffer.from(hex,'hex').toString('ascii')+') Tj')));
const options = {standardFontDataUrl:'./node_modules/pdfjs-dist/standard_fonts/'};
const result = await correctPDF(await original.save(),lib,getDocument,options);
assert.equal(result.count,2);
const updated = await getDocument({...options,data:result.bytes}).promise;
try {
  const text = (await (await updated.getPage(1)).getTextContent()).items.map(item => item.str).filter(Boolean);
  assert.deepEqual(text,['CRM 1425432','CRMRJ: 1425432',...lines.slice(2)]);
} finally {
  await updated.destroy();
}

const {identifyDocument,downloadName} = await import('./filename.mjs');
function textItem(str,x,y,width=50) {
  return {str,width,transform:[10,0,0,10,x,y]};
}
const atestado = identifyDocument([[
  textItem('Atestado médico',0,100),
  textItem('Nome do paciente:',0,80,90),
  textItem('Ana Lúcia da Silva',100,80),
  textItem('CPF:',210,80),
]]);
assert.equal(downloadName('original.pdf',atestado),'Ana Lúcia da Silva - Atestado.pdf');
assert.equal(downloadName('original.pdf',identifyDocument([[
  textItem('Laudo médico',0,100),
  textItem('Paciente: Ana da Silva',0,80),
  textItem('Paciente: Maria da Silva',0,60),
]])),'original-corrigido.pdf');
