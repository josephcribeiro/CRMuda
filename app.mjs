import {downloadName} from './filename.mjs';
import {getDocument, GlobalWorkerOptions} from './vendor/pdf.mjs';
import {correctPDF} from './engine.mjs';

GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
const fonts = new URL('./vendor/standard_fonts/',import.meta.url).href;
const input = document.querySelector('#files');
const drop = document.querySelector('#drop');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
let pending = 0;
let queue = Promise.resolve();

function enqueue(files) {
  for (const file of files) {
    pending++;
    const row = document.createElement('li');
    const info = document.createElement('div');
    const filename = document.createElement('span');
    filename.className = 'filename';
    filename.textContent = file.name;
    const detail = document.createElement('span');
    detail.className = 'detail';
    detail.textContent = 'Na fila';
    info.append(filename,detail);
    row.append(info);
    results.append(row);
    queue = queue.then(async () => {
      detail.textContent = 'Verificando PDF…';
      try {
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
          throw new Error('Selecione um arquivo PDF.');
        }
        const {bytes,count,document:metadata} = await correctPDF(new Uint8Array(await file.arrayBuffer()),
          globalThis.PDFLib,getDocument,{standardFontDataUrl:fonts});
        const download = document.createElement('a');
        download.href = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
        download.download = downloadName(file.name,metadata);
        filename.textContent = download.download;
        download.className = 'button';
        download.textContent = 'Baixar PDF';
        row.append(download);
        detail.textContent = count === 1 ? '1 ocorrência corrigida' : count+' ocorrências corrigidas';
      } catch (error) {
        const message = error.message || '';
        detail.textContent = /^(PDF |Nenhum |O formato |Selecione )/.test(message)
          ? message : 'Não foi possível processar este PDF.';
      } finally {
        pending--;
        showStatus();
      }
    });
  }
  showStatus();
}

function showStatus() {
  status.textContent = pending ? 'Processando PDFs…' : results.children.length ? 'Lote concluído' : '';
}

input.addEventListener('change',() => {
  enqueue(Array.from(input.files));
  input.value = '';
});
drop.addEventListener('dragover',event => {
  event.preventDefault();
  drop.classList.add('active');
});
drop.addEventListener('dragleave',() => drop.classList.remove('active'));
drop.addEventListener('drop',event => {
  event.preventDefault();
  drop.classList.remove('active');
  enqueue(Array.from(event.dataTransfer.files));
});
