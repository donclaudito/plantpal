import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPricing, quoteShift, readPages, normalizeName, hospitalKey } from '../../shared/shiftPricing.ts';

// Cada mês tem a própria aba. Nunca usar a aba de janeiro para atualizar outro mês.
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1WtB8B7Lg9u1R8cJ_rHVKegJQ5emQ-9Sn/export?format=csv';
// A publicação original conserva a escala de 2026; o documento editável já é de 2027.
const SHEET_2026 = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSSMUi8NwiPta8Au6fINivc4XmQKQJ_P_u7G-LPzOlA05JO_jYxjSZAxhZa0KvnSg/pub?single=true&output=csv';
const ABAS_POR_MES = {
  1: '2067775749', 2: '1249659494', 3: '1950707440', 4: '1577429902',
  5: '880845522', 6: '1473825492', 7: '637076602', 8: '534468344',
  9: '894135696', 10: '721443161', 11: '1821549843', 12: '33289472',
};
const rotuloMes = (mes) => new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('pt-BR', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
});

const MESES = {
  JANEIRO: 1, FEVEREIRO: 2, MARCO: 3, ABRIL: 4, MAIO: 5, JUNHO: 6,
  JULHO: 7, AGOSTO: 8, SETEMBRO: 9, OUTUBRO: 10, NOVEMBRO: 11, DEZEMBRO: 12,
};

const semAcentos = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const IGNORAR = ['FOLGA', 'FERIAS', 'CURSO', 'TROCA', 'AUSENTE', 'DISPONIVEL'];

const dataIso = (valor) => {
  const texto = String(valor || '');
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(texto);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return texto;
};

// Leitor de CSV que respeita campos entre aspas (com vírgulas lá dentro).
const lerCsv = (texto) => {
  const linhas = [];
  let linha = [];
  let campo = '';
  let entreAspas = false;

  for (let i = 0; i < texto.length; i += 1) {
    const caractere = texto[i];
    if (entreAspas) {
      if (caractere === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i += 1; } else { entreAspas = false; }
      } else {
        campo += caractere;
      }
    } else if (caractere === '"') {
      entreAspas = true;
    } else if (caractere === ',') {
      linha.push(campo); campo = '';
    } else if (caractere === '\n') {
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else if (caractere !== '\r') {
      campo += caractere;
    }
  }
  if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }

  return linhas
    .filter((celulas) => celulas.some((valor) => String(valor).trim().length))
    .map((celulas) => celulas.map((valor) => String(valor).trim()));
};

// Todas as linhas de turno conhecidas na escala. `base` identifica o turno do dia
// (um médico pode ter um diurno e um noturno no mesmo dia, mas não dois diurnos).
const LINHAS = [
  { teste: /^12\s*H?\s*DIA/, shift_type: 'Diurno', period: '12h', base: 'DIURNO' },
  { teste: /PRESENCIAL/, shift_type: 'Diurno', period: '6h', base: 'DIURNO' },
  { teste: /^12\s*H?\s*NOITE/, shift_type: 'Noturno', period: '12h', base: 'NOTURNO' },
  { teste: /RETAGUARDA/, shift_type: 'Diurno', period: 'retaguarda', base: 'RETAGUARDA' },
  { teste: /AMBULATORIO.*CONVENIO/, shift_type: 'AMBULATORIO CONVENIO', period: 'consultas', base: 'AMBULATORIO CONVENIO' },
  { teste: /AMBULATORIO/, shift_type: 'AMBULATORIO SUS', period: 'consultas', base: 'AMBULATORIO SUS' },
  { teste: /CIRURGIA/, shift_type: 'CIRURGIA', period: '12h', base: 'CIRURGIA' },
  { teste: /CONSULTA/, shift_type: 'CONSULTAS', period: 'consultas', base: 'CONSULTAS' },
  { teste: /COORDENADOR/, shift_type: 'Diurno', period: 'coordenador', base: 'COORDENADOR' },
  { teste: /PROFESSOR/, shift_type: 'Diurno', period: 'professor', base: 'PROFESSOR' },
  { teste: /24\s*H/, shift_type: '24h', period: '24h', base: '24H' },
  { teste: /NOTURN|NOITE/, shift_type: 'Noturno', period: '12h', base: 'NOTURNO' },
  { teste: /6\s*H\s*T|6\s*H\s*TARDE|TARDE/, shift_type: '6H TARDE', period: '6h', base: 'DIURNO' },
  { teste: /6\s*H\s*M|6\s*H\s*MANHA|MANHA/, shift_type: '6H MANHÃ', period: '6h', base: 'DIURNO' },
  { teste: /6\s*H|PARCIAL/, shift_type: 'Diurno', period: '6h', base: 'DIURNO' },
  { teste: /DIURN/, shift_type: 'Diurno', period: '12h', base: 'DIURNO' },
];

const tipoDaLinha = (rotulo) => {
  const nome = normalizeName(rotulo);
  return LINHAS.find((linha) => linha.teste.test(nome)) || null;
};

// Marcador de carga horária dentro da célula: "6H", "12h", "6H M", "6H T", "6H MANHA".
const MARCA_HORAS = /(6|12)\s*h\s*(manha|tarde|m|t)?\b/i;

// A célula pode trazer vários profissionais separados por "/" ou apenas pela carga
// horária, como "HONORIO 6h LAVOISIER 6H". Cada pedaço fica com o seu nome e horas.
const segmentos = (celula) => {
  const texto = String(celula || '');
  const marcadores = new RegExp(MARCA_HORAS.source, 'gi');
  const pedacos = [];
  let inicio = 0;
  let achado = marcadores.exec(texto);
  while (achado) {
    const fim = achado.index + achado[0].length;
    pedacos.push(texto.slice(inicio, fim));
    inicio = fim;
    achado = marcadores.exec(texto);
  }
  if (inicio < texto.length) pedacos.push(texto.slice(inicio));
  return pedacos.flatMap((pedaco) => pedaco.split('/'));
};

// Cada pedaço tem um profissional, com a sua carga horária e, nos turnos de 6h,
// a indicação de manhã (M) ou tarde (T).
const lerParte = (parte, tipoLinha) => {
  const texto = String(parte || '');
  const achado = MARCA_HORAS.exec(texto);
  const horas = achado ? Number(achado[1]) : null;
  const marca = achado && achado[2] ? achado[2][0].toUpperCase() : '';

  // O que vem entre parênteses ("LAVOISIER (OSMAR)") é quem foi substituído: o
  // turno fica com o nome de fora. Um pedaço só com ")" não é plantão nenhum.
  const nome = texto
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/[()]/g, ' ')
    .replace(MARCA_HORAS, ' ')
    .replace(/[0-9]/g, ' ')
    .replace(/[|+,;&]/g, ' ')
    .replace(/^[\s\-–.]+|[\s\-–.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!nome || !/[A-Za-zÀ-ÿ]/.test(nome)) return null;
  const chave = normalizeName(nome);
  if (IGNORAR.some((termo) => chave.includes(termo))) return null;

  let shift_type = tipoLinha.shift_type;
  let period = tipoLinha.period;
  let base = tipoLinha.base;
  let prioridade = 0;

  // Só as linhas de plantão diurno/noturno aceitam carga horária própria na célula.
  const aceitaDuracao = base === 'DIURNO' || base === 'NOTURNO';
  if (aceitaDuracao && horas === 6) {
    period = '6h';
    prioridade = 1;
    if (marca === 'M') { shift_type = '6H MANHÃ'; base = 'DIURNO'; prioridade = 2; }
    else if (marca === 'T') { shift_type = '6H TARDE'; base = 'DIURNO'; prioridade = 2; }
  } else if (aceitaDuracao && horas === 12) {
    // 12h escritas na própria célula valem o dia inteiro: ganham à indicação de 6h
    // que a mesma pessoa possa ter na linha dos plantões de 6 horas.
    period = '12h';
    prioridade = 3;
  }

  return { nome, shift_type, period, base, prioridade };
};

function extrairPlantoes(linhas) {
  let ano = null;
  let mes = null;
  let dias = [];
  const encontrados = [];
  const naoReconhecidos = [];

  for (const linha of linhas) {
    const rotulo = (linha[0] || '').trim();

    // A legenda de médicos no fim da folha marca o fim da escala.
    if (/^(EMPRESA|MEDICO)\b/.test(semAcentos(rotulo).toUpperCase())) break;

    const mesAno = /^([A-Za-z]+)\s*\/\s*(\d{4})$/.exec(semAcentos(rotulo));
    if (mesAno && MESES[mesAno[1].toUpperCase()]) {
      mes = MESES[mesAno[1].toUpperCase()];
      ano = Number(mesAno[2]);
      continue;
    }

    // Todas as colunas depois do rótulo são dias da semana.
    const colunas = linha.slice(1);
    const numeros = colunas.map((c) => (/^\d{1,2}$/.test(c) ? Number(c) : null));
    const ehLinhaDeDias = numeros.some((n) => n !== null) && colunas.every((c) => c === '' || /^\d{1,2}$/.test(c));
    if (ehLinhaDeDias) {
      dias = numeros;
      continue;
    }

    // Linha totalmente vazia fecha o bloco da semana: o que vem depois
    // (legenda de médicos, CRM) deixa de ser lido como escala.
    if (!colunas.some((c) => c !== '')) {
      if (!rotulo) dias = [];
      continue;
    }

    if (!mes || !ano || !dias.length || !rotulo) continue;

    const tipo = tipoDaLinha(rotulo);
    if (!tipo) {
      naoReconhecidos.push({ tipo: 'linha', rotulo });
      continue;
    }

    dias.forEach((dia, indice) => {
      if (!dia) return;
      const celula = colunas[indice] || '';
      if (!celula) return;

      const date = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      const partes = segmentos(celula).map((parte) => lerParte(parte, tipo)).filter(Boolean);

      if (!partes.length) {
        naoReconhecidos.push({ tipo: 'celula', rotulo, data: date, valor: celula });
        return;
      }

      // Célula com turnos de 6h sem marca ("CLAUDIO 6H / LAVOISIER 6h"): o
      // primeiro é o da manhã e o seguinte o da tarde, como nas abas que já
      // escrevem "6H M" e "6H T". Assim o mesmo turno fica sempre com o mesmo
      // nome e a mesma cor, seja qual for o ano da aba.
      let semMarca = 0;
      partes.forEach((parte) => {
        if (parte.base === 'DIURNO' && parte.period === '6h' && parte.shift_type === 'Diurno') {
          parte.shift_type = semMarca === 0 ? '6H MANHÃ' : '6H TARDE';
          parte.prioridade = 2;
          semMarca += 1;
        }
      });

      partes.forEach((parte) => {
        encontrados.push({
          date,
          shift_type: parte.shift_type,
          period: parte.period,
          base: parte.base,
          // A linha que declara o turno de 12h (dia ou noite) é a que diz a duração
          // do plantão; a linha dos plantões de 6h só indica a presença e não a
          // encurta. Por isso os nomes lidos nessa linha pesam mais.
          prioridade: parte.prioridade + (tipo.period === '12h' ? 2 : 0),
          nome: parte.nome,
          notes: `Escala Google: ${rotulo}`,
        });
      });
    });
  }

  // Um registo por dia, profissional e turno do dia. Quando a mesma pessoa aparece
  // em mais de uma linha, ganha a linha do turno de 12h, e dentro dela a indicação
  // mais explícita: 12h na célula, depois 6H M / 6H T e por fim o nome sem horas.
  const porChave = new Map();
  for (const plantao of encontrados) {
    const chave = `${plantao.date}|${normalizeName(plantao.nome)}|${plantao.base}`;
    const atual = porChave.get(chave);
    if (!atual || plantao.prioridade > atual.prioridade) porChave.set(chave, plantao);
  }

  return { plantoes: [...porChave.values()], naoReconhecidos };
}

// Turno do dia a que um registo já existente pertence, para comparar com a planilha
// independentemente de o tipo estar escrito como "Diurno" ou "6H MANHÃ".
const baseDoRegisto = (registro) => {
  const tipo = normalizeName(registro.shift_type);
  const periodo = normalizeName(registro.period);
  if (tipo.includes('AMBULATORIO')) return tipo.includes('CONVENIO') ? 'AMBULATORIO CONVENIO' : 'AMBULATORIO SUS';
  if (tipo.includes('CIRURGIA')) return 'CIRURGIA';
  if (tipo.includes('CONSULTA') || periodo === 'CONSULTAS') return 'CONSULTAS';
  if (tipo.includes('RETAGUARDA') || periodo === 'RETAGUARDA') return 'RETAGUARDA';
  if (tipo.includes('COORDENADOR')) return 'COORDENADOR';
  if (tipo.includes('PROFESSOR')) return 'PROFESSOR';
  if (tipo.includes('24')) return '24H';
  if (tipo.includes('NOTURN') || tipo.includes('NOITE')) return 'NOTURNO';
  return 'DIURNO';
};

const chaveDoRegisto = (registro) => `${dataIso(registro.date)}|${normalizeName(registro.doctor_name)}|${baseDoRegisto(registro)}`;
const daPlanilha = (registro) => String(registro.notes || '').startsWith('Escala Google');

const acharMedicoEm = (contexto, nome) => {
  const alvo = normalizeName(nome);
  if (!alvo) return null;
  const exato = contexto.doctors.find((d) => normalizeName(d.full_name) === alvo);
  if (exato) return exato;
  const parciais = contexto.doctors.filter((d) => {
    const nomeMedico = normalizeName(d.full_name);
    return nomeMedico.includes(alvo) || alvo.includes(nomeMedico);
  });
  return parciais.length === 1 ? parciais[0] : null;
};

// Importa (ou apenas simula) um mês. Devolve sempre um objeto serializável;
// `erro` indica que aquele mês não pode ser alterado.
const importarMes = async ({ base44, contexto, hospital, mesSolicitado, dryRun }) => {
  const numeroMes = Number(mesSolicitado.slice(5));
  const origem = mesSolicitado.startsWith('2026-') ? SHEET_2026 : SHEET_URL;
  const url = `${origem}&gid=${ABAS_POR_MES[numeroMes]}`;
  const resposta = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!resposta.ok) return { mes: mesSolicitado, erro: `Não foi possível ler a planilha (${resposta.status}).` };

  const { plantoes, naoReconhecidos } = extrairPlantoes(lerCsv(await resposta.text()));
  if (!plantoes.length) return { mes: mesSolicitado, vazio: true };

  // O ano vem do rótulo da própria aba (ex.: "DEZEMBRO / 2027"). Plantões nunca mudam
  // de ano: se a aba não for do mês e ano escolhidos na agenda, nada é alterado.
  const meses = [...new Set(plantoes.map((p) => p.date.slice(0, 7)))].sort().reverse();
  if (meses.some((mesPlanilha) => mesPlanilha !== mesSolicitado)) {
    return { mes: mesSolicitado, erro: `A aba da planilha é de ${meses.map(rotuloMes).join(', ')}, não de ${rotuloMes(mesSolicitado)}.` };
  }

  const inicioProximoMes = new Date(Date.UTC(Number(mesSolicitado.slice(0, 4)), numeroMes, 1)).toISOString().slice(0, 10);
  const existentes = (await readPages(base44.entities.Shift, {
    date: { $gte: `${mesSolicitado}-01`, $lt: inicioProximoMes },
  })).filter((registro) => hospitalKey(registro.hospital) === hospitalKey(hospital));

  const porChave = new Map();
  for (const registro of existentes) {
    const chaveRegistro = chaveDoRegisto(registro);
    porChave.set(chaveRegistro, [...(porChave.get(chaveRegistro) || []), registro]);
  }

  const novos = [];
  const atualizacoes = [];
  const aApagar = [];
  const profissionais = new Set();
  const semMedico = new Set();
  const chavesDaPlanilha = new Set();
  let ignorados = 0;

  for (const plantao of plantoes) {
    const medico = acharMedicoEm(contexto, plantao.nome);
    const doctorName = medico?.full_name || plantao.nome;
    if (!medico) semMedico.add(plantao.nome);
    profissionais.add(doctorName);

    const registro = {
      date: plantao.date,
      doctor_id: medico?.id || '',
      doctor_name: doctorName,
      hospital,
      shift_type: plantao.shift_type,
      period: plantao.period,
    };
    const chavePlantao = chaveDoRegisto(registro);
    chavesDaPlanilha.add(chavePlantao);

    const existentesDoDia = porChave.get(chavePlantao) || [];
    if (!existentesDoDia.length) {
      const cotacao = quoteShift(contexto, { ...registro, usar_valor_informado: false });
      novos.push({ ...registro, value: cotacao.value, status: 'Realizado', notes: plantao.notes });
      continue;
    }

    // Já existe no app: atualiza esse registo e apaga cópias que a própria importação criou antes.
    const principal = existentesDoDia.find((item) => !daPlanilha(item)) || existentesDoDia[0];
    for (const copia of existentesDoDia) {
      if (copia.id !== principal.id && daPlanilha(copia) && copia.status !== 'Pago') aApagar.push(copia.id);
    }
    if (principal.status === 'Pago') {
      ignorados += 1;
      continue;
    }

    const mudancas = {};
    if (daPlanilha(principal)) {
      const cotacao = quoteShift(contexto, { ...principal, ...registro });
      if (principal.doctor_id !== registro.doctor_id) mudancas.doctor_id = registro.doctor_id;
      if (principal.doctor_name !== registro.doctor_name) mudancas.doctor_name = registro.doctor_name;
      if (normalizeName(principal.shift_type) !== normalizeName(plantao.shift_type)) mudancas.shift_type = plantao.shift_type;
      if (principal.period !== plantao.period) mudancas.period = plantao.period;
      if (principal.value !== cotacao.value) mudancas.value = cotacao.value;
      if (principal.notes !== plantao.notes) mudancas.notes = plantao.notes;
    } else if (!principal.doctor_id && registro.doctor_id) {
      mudancas.doctor_id = registro.doctor_id;
    }
    if (!Object.keys(mudancas).length) {
      ignorados += 1;
      continue;
    }
    atualizacoes.push({ id: principal.id, ...mudancas });
  }

  // Mantém a lista fiel à planilha: apaga apenas importações anteriores que saíram
  // da escala no mesmo dia (nunca plantões já pagos nem os editados manualmente).
  const datasNaPlanilha = new Set(plantoes.map((p) => dataIso(p.date)));
  for (const registro of existentes) {
    if (
      daPlanilha(registro) &&
      registro.status !== 'Pago' &&
      datasNaPlanilha.has(dataIso(registro.date)) &&
      !chavesDaPlanilha.has(chaveDoRegisto(registro))
    ) {
      aApagar.push(registro.id);
    }
  }

  const idsApagar = [...new Set(aApagar)];
  const resultado = {
    mes: mesSolicitado,
    meses,
    origem: url,
    encontrados: plantoes.length,
    criados: novos.length,
    atualizados: atualizacoes.length,
    removidos: idsApagar.length,
    ignorados,
    profissionais: [...profissionais],
    semMedico: [...semMedico],
    naoReconhecidos,
    novos,
    alteracoes: atualizacoes,
  };
  if (dryRun) return resultado;

  for (let i = 0; i < novos.length; i += 100) {
    await base44.entities.Shift.bulkCreate(novos.slice(i, i + 100));
  }
  for (let i = 0; i < atualizacoes.length; i += 100) {
    await base44.entities.Shift.bulkUpdate(atualizacoes.slice(i, i + 100));
  }
  if (idsApagar.length) {
    await base44.entities.Shift.deleteMany({ id: { $in: idsApagar } });
  }

  return resultado;
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Sessão inválida.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Apenas administradores podem importar plantões.' }, { status: 403 });

    const { hospital, mes, ano, todosOsMeses = false, dryRun = false } = await req.json().catch(() => ({}));
    if (typeof hospital !== 'string' || !hospital.trim() || hospital.length > 200) {
      return Response.json({ error: 'Indique o hospital dos plantões.' }, { status: 400 });
    }
    if (typeof dryRun !== 'boolean' || typeof todosOsMeses !== 'boolean') {
      return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
    }
    if (todosOsMeses && (!Number.isInteger(ano) || ano < 2000 || ano > 2100)) {
      return Response.json({ error: 'Indique o ano a corrigir.' }, { status: 400 });
    }

    const mesSolicitado = todosOsMeses ? '' : mes ?? new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
    }).format(new Date());
    if (!todosOsMeses && (typeof mesSolicitado !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mesSolicitado))) {
      return Response.json({ error: 'Indique o mês no formato AAAA-MM.' }, { status: 400 });
    }

    const contexto = await loadPricing(base44);
    const hospitalNome = contexto.hospitals.find((h) => hospitalKey(h.name) === hospitalKey(hospital))?.name;
    if (!hospitalNome) return Response.json({ error: 'Hospital não encontrado.' }, { status: 400 });

    if (!todosOsMeses) {
      const resultado = await importarMes({ base44, contexto, hospital: hospitalNome, mesSolicitado, dryRun });
      if (resultado.erro) return Response.json({ error: resultado.erro, mesSolicitado, meses: resultado.meses }, { status: 409 });
      if (resultado.vazio) return Response.json({ error: `Nenhum plantão encontrado na aba de ${rotuloMes(mesSolicitado)}.` }, { status: 400 });
      return Response.json({ ...resultado, hospital: hospitalNome });
    }

    // Ano inteiro: um mês de cada vez, para respeitar os limites de escrita da base.
    const meses = [];
    const erros = [];
    const totais = { encontrados: 0, criados: 0, atualizados: 0, removidos: 0, ignorados: 0 };
    const profissionais = new Set();
    const semMedico = new Set();
    const naoReconhecidos = [];
    const alteracoes = [];
    const novos = [];
    for (let numero = 1; numero <= 12; numero += 1) {
      const alvo = `${ano}-${String(numero).padStart(2, '0')}`;
      const resultado = await importarMes({ base44, contexto, hospital: hospitalNome, mesSolicitado: alvo, dryRun });
      if (resultado.erro) { erros.push({ mes: alvo, erro: resultado.erro }); continue; }
      if (resultado.vazio) continue;
      meses.push(alvo);
      totais.encontrados += resultado.encontrados;
      totais.criados += resultado.criados;
      totais.atualizados += resultado.atualizados;
      totais.removidos += resultado.removidos;
      totais.ignorados += resultado.ignorados;
      resultado.profissionais.forEach((nome) => profissionais.add(nome));
      resultado.semMedico.forEach((nome) => semMedico.add(nome));
      naoReconhecidos.push(...resultado.naoReconhecidos);
      alteracoes.push(...resultado.alteracoes);
      novos.push(...resultado.novos.map(({ date, doctor_name, shift_type, period, value }) => ({ date, doctor_name, shift_type, period, value })));
    }

    return Response.json({
      ano,
      hospital: hospitalNome,
      meses,
      ...totais,
      profissionais: [...profissionais],
      semMedico: [...semMedico].slice(0, 20),
      naoReconhecidos: naoReconhecidos.slice(0, 20),
      erros,
      alteracoes,
      plantoes: novos.slice(0, 20),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}