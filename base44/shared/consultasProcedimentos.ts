import { normalizeName, hospitalKey, money } from './shiftPricing.ts';

export const isoDate = (value) => {
  const bruto = String(value || '').trim();
  const iso = bruto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = bruto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : bruto;
};

export const momentoDoRegisto = (record) =>
  new Date(record?.updated_date || record?.created_date || 0).getTime() || 0;

export const chaveConsulta = (doctorName, hospital, data) =>
  JSON.stringify([normalizeName(doctorName), hospitalKey(hospital), isoDate(data)]);

export const rotuloConsulta = (shiftType) => `Consultas · ${String(shiftType || '').trim()}`.trim();

// Período guardado na descrição do procedimento ("Consultas · DIURNO MANHÃ").
export const periodoDoProcedimento = (procedimento) => {
  const descricao = String(procedimento?.descricao || '').trim();
  const encontrado = descricao.match(/^consultas?\b[\s·:\-–]*(.*)$/i);
  return (encontrado ? encontrado[1] : '').trim();
};

const totalProcedimento = (procedimento) =>
  (Number(procedimento?.quantidade) || 0) * (Number(procedimento?.valor) || 0);

// Só manhã e tarde identificam períodos diferentes no mesmo dia; os restantes
// rótulos (CONSULTAS, DIURNO, ESPECIAL…) descrevem o mesmo atendimento.
const periodoEspecifico = (periodo) => {
  const nome = normalizeName(periodo);
  if (nome.includes('MANHA')) return 'MANHA';
  if (nome.includes('TARDE')) return 'TARDE';
  return '';
};

const mesmoAtendimento = (a, b) => {
  const periodoA = periodoEspecifico(periodoDoProcedimento(a));
  const periodoB = periodoEspecifico(periodoDoProcedimento(b));
  return !periodoA || !periodoB || periodoA === periodoB;
};

// Registos repetidos do mesmo atendimento (médico, hospital e data) ficam num só:
// prevalece o preenchido mais recente, nunca o de maior valor antigo.
export function deduplicarConsultas(procedimentos = []) {
  const grupos = new Map();
  for (const procedimento of procedimentos) {
    const chave = chaveConsulta(procedimento.doctor_name, procedimento.hospital_name, procedimento.data);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(procedimento);
  }
  const unicos = [];
  for (const grupo of grupos.values()) {
    const preenchido = p => (Number(p.quantidade) || 0) > 0 || totalProcedimento(p) > 0;
    const ordenado = [...grupo].sort((a, b) =>
      Number(preenchido(b)) - Number(preenchido(a)) || momentoDoRegisto(b) - momentoDoRegisto(a));
    const mantidos = [];
    for (const procedimento of ordenado) {
      if (mantidos.some(mantido => mesmoAtendimento(mantido, procedimento))) continue;
      mantidos.push(procedimento);
    }
    unicos.push(...mantidos);
  }
  return unicos;
}

// Liga cada plantão de consultas ao procedimento que o representa no faturamento.
export function casarConsultas(shifts = [], procedimentos = []) {
  const unicos = deduplicarConsultas(procedimentos);
  const grupos = new Map();
  for (const procedimento of unicos) {
    const chave = chaveConsulta(procedimento.doctor_name, procedimento.hospital_name, procedimento.data);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(procedimento);
  }

  const usados = new Set();
  const pares = [];
  const plantoesSemProcedimento = [];
  const ordenados = [...shifts].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || '')) || String(a.shift_type || '').localeCompare(String(b.shift_type || '')));

  for (const shift of ordenados) {
    const candidatos = grupos.get(chaveConsulta(shift.doctor_name, shift.hospital, shift.date)) || [];
    const periodo = String(shift.shift_type || '').trim();
    const restantes = candidatos.filter(p => !usados.has(p.id));
    const mesmoPeriodo = (procedimento) =>
      normalizeName(periodoDoProcedimento(procedimento)) === normalizeName(periodo);
    const generico = (procedimento) => !periodoEspecifico(periodoDoProcedimento(procedimento));
    // Um só registo no dia é sempre o mesmo atendimento; com manhã e tarde,
    // cada plantão fica com o seu período.
    const procedimento = periodo
      ? restantes.find(mesmoPeriodo)
        || restantes.find(generico)
        || (restantes.length === 1 ? restantes[0] : undefined)
      : restantes[0];
    if (procedimento) {
      usados.add(procedimento.id);
      pares.push({ shift, procedimento });
    } else {
      plantoesSemProcedimento.push(shift);
    }
  }

  return {
    pares,
    plantoesSemProcedimento,
    procedimentosSemPlantao: unicos.filter(p => !usados.has(p.id)),
  };
}

// Entre agenda e procedimento, usa o atendimento preenchido mais recente.
// A cotação aplica depois o valor configurado para a própria unidade.
export const linhaDoProcedimento = (procedimento, shift = null, valorPadrao = 0) => {
  const usarPlantao = shift && momentoDoRegisto(shift) > momentoDoRegisto(procedimento)
    && Number.isFinite(shift.quantidade_consultas);
  const quantidade = usarPlantao ? Math.max(0, Number(shift.quantidade_consultas)) : Math.max(0, Number(procedimento.quantidade) || 0);
  const valor = Number(usarPlantao ? shift.valor_consulta : procedimento.valor) || Number(shift?.valor_consulta) || Number(valorPadrao) || 0;
  return {
    doctor_name: procedimento.doctor_name || shift?.doctor_name,
    hospital: procedimento.hospital_name || shift?.hospital,
    shift_type: String(shift?.shift_type || periodoDoProcedimento(procedimento) || '').trim(),
    period: 'consultas',
    count: 1,
    quantidade_consultas: quantidade,
    valor_consulta: valor,
    sum_value: money(quantidade * valor),
    date: procedimento.data || shift?.date,
  };
};

export const linhaDoPlantao = (shift, valorPadrao = 0) => {
  const quantidade = Number(shift.quantidade_consultas) || 0;
  const valor = Number(shift.valor_consulta) || Number(valorPadrao) || 0;
  return {
    doctor_name: shift.doctor_name,
    hospital: shift.hospital,
    shift_type: shift.shift_type,
    period: 'consultas',
    count: 1,
    quantidade_consultas: quantidade,
    valor_consulta: valor,
    sum_value: money(quantidade * valor),
    date: shift.date,
  };
};