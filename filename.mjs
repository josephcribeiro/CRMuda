const types = [
  [/^(?:receitu[aá]rio|receita(?: m[eé]dica)?|prescri[cç][aã]o m[eé]dica)(?:\b.*)?$/iu, 'Receita'],
  [/^atestado(?:\s|$)/iu, 'Atestado'],
  [/^laudo(?:\s|$)/iu, 'Laudo'],
  [/^(?:requisi[cç][aã]o|solicita[cç][aã]o|pedido) de exames?\b/iu, 'Pedido de exame'],
  [/^encaminhamento(?:\s|$)/iu, 'Encaminhamento'],
  [/^declara[cç][aã]o(?:\s|$)/iu, 'Declaração'],
  [/^relat[oó]rio m[eé]dico\b/iu, 'Relatório médico'],
];

const patientLabel = /^(?:nome (?:completo )?d[oa] (?:paciente|usu[aá]ri[oa])|paciente)\s*:/iu;
const civilLabel = /^nome civil\s*:/iu;
const namePattern = /^\p{L}[\p{L}\p{M}'’.-]*(?:\s+\p{L}[\p{L}\p{M}'’.-]*)*$/u;

function patientValue(label, items, pattern) {
  const inline = label.str.trim().replace(pattern,'').trim();
  if (inline) return inline.split(/\s+(?=(?:CPF|CNS|idade|sexo|data de nascimento|nascimento|telefone)\s*:)/iu)[0];

  const [a,b,,,x,y] = label.transform;
  const size = Math.hypot(a,b);
  if (!size) return '';
  const candidates = items.flatMap(item => {
    if (item === label || !item.str.trim()) return [];
    const [ia,ib,,,ix,iy] = item.transform;
    if (ia*a + ib*b <= 0) return [];
    const along = ((ix-x)*a + (iy-y)*b)/size;
    const across = ((iy-y)*a - (ix-x)*b)/size;
    return Math.abs(across) < 1 && along >= label.width-.5 &&
      along-label.width < size*8 ? [{item,along}] : [];
  });
  candidates.sort((left,right) => left.along-right.along);
  const [first,...rest] = candidates;
  if (!first) return '';
  let value = first.item.str.trim();
  let end = first.along + first.item.width;
  for (const {item,along} of rest) {
    if (along-end > size || !namePattern.test(item.str.trim())) break;
    value += ' '+item.str.trim();
    end = along + item.width;
  }
  return value;
}

export function identifyDocument(pages) {
  const patientNames = new Map();
  const civilNames = new Map();
  const documentTypes = new Set();

  for (const items of pages) {
    const hasPatientSection = items.some(item => /identifica[cç][aã]o d[oa] paciente/iu.test(item.str));
    for (const item of items) {
      const text = item.str.trim();
      const type = types.find(([pattern]) => pattern.test(text));
      if (type) documentTypes.add(type[1]);

      const explicit = patientLabel.test(text);
      if (!explicit && !(hasPatientSection && civilLabel.test(text))) continue;
      const value = patientValue(item,items,explicit ? patientLabel : civilLabel)
        .replace(/\s+/gu,' ').normalize('NFC');
      if (!namePattern.test(value) || value.length > 120 ||
        /^(?:nome(?: completo| civil| social)?|n[aã]o informado|sem nome|paciente|usu[aá]rio)$/iu.test(value)) continue;
      const names = explicit ? patientNames : civilNames;
      names.set(value.toLocaleLowerCase('pt-BR'),value);
    }
  }

  const names = patientNames.size ? patientNames : civilNames;
  return {
    patient: names.size === 1 ? names.values().next().value : undefined,
    type: documentTypes.size === 1 ? documentTypes.values().next().value : undefined,
  };
}

export function downloadName(original, {patient,type}) {
  if (patient && type) return `${patient.replace(/[<>:"/\\|?*]/g,'').replace(/[. ]+$/g,'')} - ${type}.pdf`;
  return original.replace(/\.pdf$/i,'')+'-corrigido.pdf';
}
