import { monthKeyFromDate } from '@/lib/dateKeys';
import { procedimentoTotal } from '@/lib/procedimentoTotals';
import { categoriaDoPlantao } from '@/lib/categoriaPlantao';
import { horasDoRegisto, horasDoRotulo } from '@/lib/shiftHours';
import { normalizarNome, normalizarHospital } from '@/lib/shiftFilters';

const centavos = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

const vazio = () => ({ plantoes: 0, consultas: 0, ambulatorios: 0, ambulatoriosSus: 0, ambulatoriosConvenio: 0, cirurgias: 0, horasConsultas: 0, valorPlantoes: 0, valorConsultas: 0, valorAmbulatorios: 0, valorAmbulatoriosSus: 0, valorAmbulatoriosConvenio: 0, valorCirurgias: 0, valorBruto: 0, valorDescontos: 0, valorLiquido: 0 });

// Médico + hospital + dia identificam um atendimento de consultas, que pode
// chegar como plantão, como procedimento ou como os dois.
const chaveAtendimento = (medico, hospital, data) =>
  [normalizarNome(medico), normalizarHospital(hospital), String(data || '').slice(0, 10)].join('|');

/**
 * Soma plantões, consultas e cirurgias de cada mês, já com os filtros aplicados pela página.
 * Cada plantão entra na sua categoria (plantão, consulta ou ambulatório) pelo período e tipo.
 * Nas consultas, o plantão e o procedimento do mesmo atendimento contam uma só vez, e as
 * horas vêm da duração real de cada registo (6h, 12h ou a faixa do rótulo).
 */
export const resumirPorMes = ({ shifts = [], procedimentos = [], consultas = [] } = {}) => {
  const mapa = new Map();

  const linha = (mes) => {
    if (!mapa.has(mes)) mapa.set(mes, { mes, ...vazio() });
    return mapa.get(mes);
  };

  const gruposConsultas = new Map();
  const grupo = (medico, hospital, data) => {
    const chave = chaveAtendimento(medico, hospital, data);
    if (!gruposConsultas.has(chave)) {
      gruposConsultas.set(chave, { mes: monthKeyFromDate(data), plantoes: 0, procedimentos: 0, horas: 0, horasProcedimento: 0 });
    }
    return gruposConsultas.get(chave);
  };

  shifts.forEach((shift) => {
    const mes = monthKeyFromDate(shift.date);
    if (!mes) return;
    const row = linha(mes);
    row.valorPlantoes += Number(shift.value) || 0;

    if (categoriaDoPlantao(shift) === 'consultas') {
      const atendimento = grupo(shift.doctor_name, shift.hospital, shift.date);
      atendimento.plantoes += 1;
      atendimento.horas += horasDoRegisto(shift);
      return;
    }
    row[categoriaDoPlantao(shift)] += 1;
  });

  consultas.forEach((consulta) => {
    if (!monthKeyFromDate(consulta.data)) return;
    const atendimento = grupo(consulta.doctor_name, consulta.hospital_name, consulta.data);
    atendimento.procedimentos += 1;
    atendimento.horasProcedimento = Math.max(atendimento.horasProcedimento, horasDoRotulo(consulta.descricao) ?? 12);
  });

  gruposConsultas.forEach((atendimento) => {
    if (!atendimento.mes) return;
    const row = linha(atendimento.mes);
    row.consultas += Math.max(atendimento.plantoes, atendimento.procedimentos);
    row.horasConsultas += atendimento.horas
      + Math.max(0, atendimento.procedimentos - atendimento.plantoes) * atendimento.horasProcedimento;
  });

  procedimentos.forEach((procedimento) => {
    const mes = monthKeyFromDate(procedimento.data);
    if (!mes) return;
    const row = linha(mes);
    row.cirurgias += 1;
    row.valorCirurgias += procedimentoTotal(procedimento);
  });

  const rows = Array.from(mapa.values())
    .map((row) => ({
      ...row,
      valorPlantoes: centavos(row.valorPlantoes),
      valorCirurgias: centavos(row.valorCirurgias),
    }))
    .sort((a, b) => b.mes.localeCompare(a.mes));

  const totais = rows.reduce(
    (acc, row) => ({
      plantoes: acc.plantoes + row.plantoes,
      consultas: acc.consultas + row.consultas,
      ambulatorios: acc.ambulatorios + row.ambulatorios,
      cirurgias: acc.cirurgias + row.cirurgias,
      horasConsultas: acc.horasConsultas + row.horasConsultas,
      valorPlantoes: centavos(acc.valorPlantoes + row.valorPlantoes),
      valorAmbulatorios: centavos(acc.valorAmbulatorios + row.valorAmbulatorios),
      valorCirurgias: centavos(acc.valorCirurgias + row.valorCirurgias),
    }),
    vazio()
  );

  return { rows, totais, totalGeral: centavos(totais.valorPlantoes + totais.valorCirurgias) };
};

export const resumoDoMes = (resumo, mes) => {
  if (!mes || mes === 'all') return resumo.totais;
  const row = resumo.rows.find((item) => item.mes === mes);
  return row
    ? {
        plantoes: row.plantoes,
        registrosPlantoes: row.registrosPlantoes,
        plantoes6h: row.plantoes6h,
        plantoes12h: row.plantoes12h,
        consultas: row.consultas,
        ambulatorios: row.ambulatorios,
        ambulatoriosSus: row.ambulatoriosSus,
        consultasAtendidasSus: row.consultasAtendidasSus,
        valorBrutoAmbulatoriosSus: row.valorBrutoAmbulatoriosSus,
        valorDescontosAmbulatoriosSus: row.valorDescontosAmbulatoriosSus,
        valoresConsultaAmbulatorioSus: row.valoresConsultaAmbulatorioSus,
        ambulatoriosConvenio: row.ambulatoriosConvenio,
        consultasAtendidasConvenio: row.consultasAtendidasConvenio,
        valorBrutoAmbulatoriosConvenio: row.valorBrutoAmbulatoriosConvenio,
        valorDescontosAmbulatoriosConvenio: row.valorDescontosAmbulatoriosConvenio,
        valoresConsultaAmbulatorioConvenio: row.valoresConsultaAmbulatorioConvenio,
        cirurgias: row.cirurgias,
        horasConsultas: row.horasConsultas,
        valorPlantoes: row.valorPlantoes,
        valorConsultas: row.valorConsultas,
        valorAmbulatorios: row.valorAmbulatorios,
        valorAmbulatoriosSus: row.valorAmbulatoriosSus,
        valorAmbulatoriosConvenio: row.valorAmbulatoriosConvenio,
        valorCirurgias: row.valorCirurgias,
        valorBruto: row.valorBruto,
        valorDescontos: row.valorDescontos,
        valorLiquido: row.valorLiquido,
      }
    : vazio();
};