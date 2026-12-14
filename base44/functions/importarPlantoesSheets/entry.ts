import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPricing, quoteShift, readPages, normalizeName, hospitalKey } from '../../shared/shiftPricing.ts';

// Exportação direta da aba atual da planilha. A versão "publicar na web" fica
// congelada no momento em que foi publicada e por isso não trazia os meses novos.
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1WtB8B7Lg9u1R8cJ_rHVKegJQ5emQ-9Sn/export?format=csv&gid=2067775749';

const MESES = {
  JANEIRO: 1, FEVEREIRO: 2, MARCO: 3, ABRIL: 4, MAIO: 5, JUNHO: 6,
  JULHO: 7, AGOSTO: 8, SETEMBRO: 9, OUTUBRO: 10, NOVEMBRO: 11, DEZEMBRO: 12,
};

const semAcentos = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const IGNORAR = ['FOLGA', 'FERIAS', 'CURSO', 'TROCA', 'AUSENTE', 'DISPONIVEL'];

const limparNome = (celula) =>
  String(celula || '')
    .replace(/\b(6|12)\s*h\b/gi, ' ')
    .replace(/[0-9]/g, ' ')
    .replace(/[|+,;&]/g, ' ')
    .replace(/^[\s\-–]+|[\s\-–]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Uma célula pode ter vários profissionais separados por "/", cada um com a sua carga horária.
const profissionaisDaCelula = (celula) =>
  String(celula || '')
    .split('/')
    .map((parte) => ({
      nome: limparNome(parte),
      meioPeriodo: /6\s*h/i.test(parte),
    }))
    .filter((item) => item.nome && !IGNORAR.some((termo) => normalizeName(item.nome).includes(termo)));

const lerCsv = (texto) =>
  texto
    .split(/\r?\n/)
    .filter((linha) => linha.trim().length)
    .map((linha) => linha.split(',').map((campo) => campo.replace(/^"|"$/g, '').trim()));

const tipoDaLinha = (rotulo) => {
  const nome = normalizeName(rotulo);
  if (nome.startsWith('12H DIA')) return { shift_type: 'Diurno', period: '12h', presencial: false };
  if (nome.includes('PRESENCIAL')) return { shift_type: 'Diurno', period: '6h', presencial: true };
  if (nome.startsWith('12H NOITE')) return { shift_type: 'Noturno', period: '12h', presencial: false };
  return null;
};

function extrairPlantoes(linhas) {
  let ano = null;
  let mes = null;
  let dias = [];
  const encontrados = [];

  for (const linha of linhas) {
    const rotulo = (linha[0] || '').trim();

    const mesAno = /^([A-Za-z]+)\s*\/\s*(\d{4})$/.exec(semAcentos(rotulo));
    if (mesAno && MESES[mesAno[1].toUpperCase()]) {
      mes = MESES[mesAno[1].toUpperCase()];
      ano = Number(mesAno[2]);
      continue;
    }

    const colunas = linha.slice(1, 8);
    const numeros = colunas.map((c) => (/^\d{1,2}$/.test(c) ? Number(c) : null));
    const ehLinhaDeDias = numeros.some((n) => n !== null) && colunas.every((c) => c === '' || /^\d{1,2}$/.test(c));
    if (ehLinhaDeDias) {
      dias = numeros;
      continue;
    }

    if (!mes || !ano || !dias.length) continue;
    const tipo = tipoDaLinha(rotulo);
    if (!tipo) continue;

    dias.forEach((dia, indice) => {
      if (!dia) return;
      const celula = colunas[indice] || '';
      const profissionais = profissionaisDaCelula(celula);
      if (!profissionais.length) return;

      profissionais.forEach((profissional) => {
        encontrados.push({
          date: `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`,
          shift_type: tipo.shift_type,
          period: profissional.meioPeriodo ? '6h' : tipo.period,
          nome: profissional.nome,
          notes: `Escala Google: ${rotulo}`,
          presencial: tipo.presencial,
        });
      });
    });
  }

  // A linha "Plantão presencial 6h" repete quem já está escalado nas linhas de 12h do dia.
  // Fica apenas um registo por dia, tipo de plantão e profissional, dando prioridade às linhas de 12h.
  const vistos = new Set();
  return encontrados
    .sort((a, b) => Number(a.presencial) - Number(b.presencial))
    .filter((plantao) => {
      const chavePlantao = `${dataIso(plantao.date)}|${normalizeName(plantao.shift_type)}|${normalizeName(plantao.nome)}`;
      if (vistos.has(chavePlantao)) return false;
      vistos.add(chavePlantao);
      return true;
    });
}

const dataIso = (valor) => {
  const texto = String(valor || '');
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(texto);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return texto;
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Sessão inválida.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Apenas administradores podem importar plantões.' }, { status: 403 });

    const { hospital } = await req.json().catch(() => ({}));
    if (typeof hospital !== 'string' || !hospital.trim() || hospital.length > 200) {
      return Response.json({ error: 'Indique o hospital dos plantões.' }, { status: 400 });
    }

    const resposta = await fetch(SHEET_URL, { signal: AbortSignal.timeout(15000) });
    if (!resposta.ok) return Response.json({ error: `Não foi possível ler a planilha (${resposta.status}).` }, { status: 502 });

    const encontrados = extrairPlantoes(lerCsv(await resposta.text()));
    if (!encontrados.length) return Response.json({ error: 'Nenhum plantão encontrado na planilha.' }, { status: 400 });

    const contexto = await loadPricing(base44);
    const hospitalNome = contexto.hospitals.find((h) => hospitalKey(h.name) === hospitalKey(hospital))?.name
      || contexto.hospitals.find((h) => hospitalKey(h.name) === 'CSSM')?.name;
    if (!hospitalNome) return Response.json({ error: 'Hospital não encontrado.' }, { status: 400 });

    const acharMedico = (nome) => {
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

    // Um médico pode ter turno de dia e de noite no mesmo dia, por isso a comparação
    // é por dia + hospital + médico + tipo de plantão (nunca pela duração).
    const chave = (s) => `${dataIso(s.date)}|${hospitalKey(s.hospital || hospitalNome)}|${normalizeName(s.doctor_name)}|${normalizeName(s.shift_type)}`;
    const daPlanilha = (registro) => String(registro.notes || '').startsWith('Escala Google');

    const existentes = (await readPages(base44.entities.Shift))
      .filter((registro) => hospitalKey(registro.hospital) === hospitalKey(hospitalNome));

    const porChave = new Map();
    for (const registro of existentes) {
      const chaveRegistro = chave(registro);
      porChave.set(chaveRegistro, [...(porChave.get(chaveRegistro) || []), registro]);
    }

    const novos = [];
    const atualizacoes = [];
    const aApagar = [];
    const profissionais = new Set();
    const chavesDaPlanilha = new Set();
    let ignorados = 0;
    let atualizados = 0;

    for (const plantao of encontrados) {
      const medico = acharMedico(plantao.nome);
      const doctorName = medico?.full_name || plantao.nome;
      profissionais.add(doctorName);
      const registro = {
        date: plantao.date,
        doctor_id: medico?.id || '',
        doctor_name: doctorName,
        hospital: hospitalNome,
        shift_type: plantao.shift_type,
        period: plantao.period,
      };
      const chavePlantao = chave(registro);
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
        const cotacao = quoteShift(contexto, { ...registro, usar_valor_informado: false });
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
      atualizados += 1;
    }

    for (let i = 0; i < novos.length; i += 100) {
      await base44.entities.Shift.bulkCreate(novos.slice(i, i + 100));
    }
    for (let i = 0; i < atualizacoes.length; i += 100) {
      await base44.entities.Shift.bulkUpdate(atualizacoes.slice(i, i + 100));
    }

    // Mantém a lista fiel à planilha: apaga apenas importações anteriores que saíram
    // da escala no mesmo dia (nunca plantões já pagos nem os editados manualmente).
    const datasNaPlanilha = new Set(encontrados.map((p) => dataIso(p.date)));
    for (const registro of existentes) {
      if (
        daPlanilha(registro) &&
        registro.status !== 'Pago' &&
        datasNaPlanilha.has(dataIso(registro.date)) &&
        !chavesDaPlanilha.has(chave(registro))
      ) {
        aApagar.push(registro.id);
      }
    }

    const idsApagar = [...new Set(aApagar)];
    if (idsApagar.length) {
      await base44.entities.Shift.deleteMany({ id: { $in: idsApagar } });
    }

    return Response.json({
      hospital: hospitalNome,
      encontrados: encontrados.length,
      criados: novos.length,
      atualizados,
      removidos: idsApagar.length,
      ignorados,
      profissionais: [...profissionais],
      plantoes: novos.map((p) => ({ date: p.date, doctor_name: p.doctor_name, shift_type: p.shift_type, period: p.period, value: p.value })),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}