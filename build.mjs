import {mkdir,cp,copyFile} from 'node:fs/promises';
await mkdir('dist/vendor',{recursive:true});
for (const file of ['index.html','style.css','app.mjs','engine.mjs','filename.mjs']) {
  await copyFile(file,`dist/${file}`);
}
for (const file of ['pdf.mjs','pdf.worker.mjs']) {
  await copyFile(`node_modules/pdfjs-dist/build/${file}`,`dist/vendor/${file}`);
}
await copyFile('node_modules/pdf-lib/dist/pdf-lib.min.js','dist/vendor/pdf-lib.min.js');
await copyFile('node_modules/pdfjs-dist/LICENSE','dist/vendor/pdfjs-LICENSE');
await copyFile('node_modules/pdf-lib/LICENSE.md','dist/vendor/pdf-lib-LICENSE.md');
await cp('node_modules/pdfjs-dist/standard_fonts','dist/vendor/standard_fonts',{recursive:true});
