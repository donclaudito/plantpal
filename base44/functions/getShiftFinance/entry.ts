import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPricing, readDistinct, readPages, hospitalKey, normalizeName, appliesTo, hospitalMatch, resolveParties, shiftCategory, consultationFallbackValue, money } from '../../shared/shiftPricing.ts';
import { casarConsultas, linhaDoProcedimento, linhaDoPlantao, isoDate } from '../../shared/consultasProcedimentos.ts';
import { summarizeShifts, financialViews, monthKeyOfDate } from '../../shared/shiftSummaries.ts';
import { monthlyFinancialReport } from '../../shared/monthlyFinancialReport.ts';

export default async function(req) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Acesso não autorizado.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito ao financeiro.' }, { status: 403 });
    const { year, month, doctor = 'all', hospital = 'all', period = 'all', allMonths = false, detailMonth = '' } = await req.json().catch(() => ({}));
    if (typeof allMonths !== 'boolean' || (!allMonths && (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12)) || [doctor, hospital, period, detailMonth].some(v => typeof v !== 'string' || v.length > 200)) return Response.json({ error: 'Filtros inválidos.' }, { status: 400 });
    // As listas de médicos e hospitais só são lidas quando servem para filtrar:
    // com todos os meses e sem filtro, os plantões lidos já trazem esses nomes.
    const precisaNomes = !allMonths || doctor !== 'all' || hospital !== 'all';
    const [context, hospitalNames, doctorNames] = await Promise.all([
      loadPricing(client),
      precisaNomes ? readDistinct(client.entities.Shift, 'hospital') : { items: [] },
      precisaNomes ? readDistinct(client.entities.Shift, 'doctor_name') : { items: [] }
    ]);
    const options = (records, names, field, normalize) => {
      const map = new Map(records.map(r => [normalize(r[field]), r[field]]));
      names.forEach(name => { if (name && !map.has(normalize(name))) map.set(normalize(name), name); });
      return Array.from(map, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'pt'));
    };
    const query = { $and: [] };
    if (!allMonths) {
      const mm = String(month).padStart(2, '0');
      const end = String(new Date(year, month, 0).getDate()).padStart(2, '0');
      query.$and.push({ $or: [{ date: { $gte: `${year}-${mm}-01`, $lte: `${year}-${mm}-${end}` } }, { date: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] });
    }
    if (doctor !== 'all') {
      const doctorName = context.doctors.find(d => d.id === doctor)?.full_name || doctor;
      query.$and.push({ doctor_name: { $in: doctorNames.items.filter(name => normalizeName(name) === normalizeName(doctorName)) } });
    }
    if (hospital !== 'all') {
      const hospitalName = context.hospitals.find(h => h.id === hospital)?.name || hospital;
      query.$and.push({ hospital: { $in: hospitalNames.items.filter(name => hospitalKey(name) === hospitalKey(hospitalName)) } });
    }
    if (period !== 'all') query.$and.push({ period });
    // O tipo do plantão entra no agrupamento para que rótulos equivalentes
    // (Diurno, Diurno manhã, Diurno tarde) fiquem na mesma categoria.
    const groupBy = ['doctor_name', 'hospital', 'period', 'shift_type', ...(allMonths ? ['date'] : [])];
    const surgeryQuery = { $and: [{ tipo: 'Cirurgia' }, { tipo_pagamento: 'Convenio' }] };
    if (!allMonths) {
      const mm = String(month).padStart(2, '0');
      const start = `${year}-${mm}-01`, end = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
      surgeryQuery.$and.push({ $or: [{ data: { $gte: start, $lte: end } }, { data: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] });
    }
    if (doctor !== 'all') {
      const doctorName = context.doctors.find(d => d.id === doctor)?.full_name || doctor;
      surgeryQuery.$and.push({ doctor_name: { $in: doctorNames.items.filter(name => normalizeName(name) === normalizeName(doctorName)) } });
    }
    if (hospital !== 'all') {
      const hospitalName = context.hospitals.find(h => h.id === hospital)?.name || hospital;
      surgeryQuery.$and.push({ hospital_name: { $in: hospitalNames.items.filter(name => hospitalKey(name) === hospitalKey(hospitalName)) } });
    }
    const wantsSurgeries = period === 'all' || period === 'cirurgias';
    const wantsConsultas = period === 'all' || period === 'consultas';
    // As consultas vêm dos procedimentos registados, por isso os plantões de
    // consultas ficam fora da agregação para não contar o mesmo período duas vezes.
    const shiftQuery = { $and: [...query.$and, ...(wantsConsultas ? [{ period: { $ne: 'consultas' } }] : [])] };
    const consultaQuery = { $and: [{ tipo: 'Consulta' }] };
    if (!allMonths) {
      const mm = String(month).padStart(2, '0');
      const start = `${year}-${mm}-01`, end = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
      consultaQuery.$and.push({ $or: [{ data: { $gte: start, $lte: end } }, { data: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] });
    }
    if (doctor !== 'all') {
      const doctorName = context.doctors.find(d => d.id === doctor)?.full_name || doctor;
      const nomes = Array.from(new Set([doctorName, ...doctorNames.items.filter(name => normalizeName(name) === normalizeName(doctorName))]));
      consultaQuery.$and.push({ doctor_name: { $in: nomes } });
    }
    if (hospital !== 'all') {
      const hospitalName = context.hospitals.find(h => h.id === hospital)?.name || hospital;
      const nomes = Array.from(new Set([hospitalName, ...hospitalNames.items.filter(name => hospitalKey(name) === hospitalKey(hospitalName))]));
      consultaQuery.$and.push({ hospital_name: { $in: nomes } });
    }
    const consultaShiftQuery = { $and: [...query.$and, { period: 'consultas' }] };
    const [estimated, actual, surgeries, consultas, plantoesConsulta, dates, plantoesCompletos] = await Promise.all([
      // Com todos os meses, os plantões são lidos por inteiro e agrupados por
      // mês no resumo: a agregação não aceita médico, hospital, período, tipo e data ao mesmo tempo.
      allMonths ? { rows: [], truncated: false } : client.entities.Shift.aggregate({ query: { $and: [...shiftQuery.$and, { usar_valor_informado: { $ne: true } }] }, groupBy, sum: ['value'] }),
      allMonths ? { rows: [], truncated: false } : client.entities.Shift.aggregate({ query: { $and: [...shiftQuery.$and, { usar_valor_informado: true }] }, groupBy: ['doctor_name', 'hospital', 'valor_bruto_informado', 'period'], sum: ['value'] }),
      wantsSurgeries ? client.entities.Procedimento.aggregate({ query: surgeryQuery, groupBy: ['doctor_name', 'hospital_name', ...(allMonths ? ['data'] : [])] }) : { rows: [], truncated: false },
      wantsConsultas ? readPages(client.entities.Procedimento, consultaQuery) : [],
      wantsConsultas ? readPages(client.entities.Shift, consultaShiftQuery) : [],
      allMonths ? { items: [] } : readDistinct(client.entities.Shift, 'date'),
      allMonths ? readPages(client.entities.Shift, shiftQuery) : []
    ]);
    if (estimated.truncated || actual.truncated || surgeries.truncated) return Response.json({ error: 'Selecione um médico ou hospital para reduzir o relatório.' }, { status: 400 });
    // Procedimentos faturados + plantões de consultas ainda sem procedimento,
    // para que nenhum período desapareça do relatório.
    const { pares, plantoesSemProcedimento, procedimentosSemPlantao } = casarConsultas(plantoesConsulta, consultas);
    // Ambulatório SUS: cada dia de atendimento vale as consultas realizadas nesse
    // dia vezes o valor por consulta. Quando o dia não traz o valor, aplica-se o
    // valor por consulta configurado para a unidade, para o dia não ficar a zeros.
    const valorPadraoDaConsulta = (doctorName, hospitalName, shiftType = '') => {
      const categoria = shiftCategory({ shift_type: shiftType, hospital: hospitalName }, 'consultas');
      if (categoria !== 'AMBULATORIO SUS') return 0;
      const parties = resolveParties(context, { doctor_name: doctorName, hospital: hospitalName });
      const score = c => (c.doctor_id ? 2 : 0) + hospitalMatch(c, parties.hospitalId, parties.hospitalName, context) * 4;
      const rate = context.rates
        .filter(c => c.tipo_calculo === 'por_periodo' && appliesTo(c, parties.doctorId, parties.hospitalId, parties.hospitalName, context))
        .sort((a, b) => score(b) - score(a) || String(b.updated_date).localeCompare(String(a.updated_date)))[0];
      return consultationFallbackValue(rate);
    };
    // Ambulatório SUS: o dia vale as consultas atendidas vezes o valor unitário
    // configurado para a unidade, substituindo o valor que venha no registo.
    const comValorConfigurado = (linha) => {
      const padrao = valorPadraoDaConsulta(linha.doctor_name, linha.hospital, linha.shift_type);
      if (!padrao) return linha;
      return { ...linha, valor_consulta: padrao, sum_value: money((Number(linha.quantidade_consultas) || 0) * padrao) };
    };
    const consultaRows = [
      ...pares.map(({ shift, procedimento }) => linhaDoProcedimento(procedimento, shift, valorPadraoDaConsulta(shift.doctor_name, shift.hospital, shift.shift_type))),
      ...procedimentosSemPlantao.map(procedimento => linhaDoProcedimento(procedimento, null, valorPadraoDaConsulta(procedimento.doctor_name, procedimento.hospital_name))),
      ...plantoesSemProcedimento.map(shift => linhaDoPlantao(shift, valorPadraoDaConsulta(shift.doctor_name, shift.hospital, shift.shift_type))),
    ].map(comValorConfigurado);
    const linhasPlantoes = allMonths
      ? plantoesCompletos.map(shift => ({ ...shift, count: 1, sum_value: Number(shift.value) || 0 }))
      : [...estimated.rows, ...actual.rows.map(row => ({ ...row, period: row.period || 'consultas', usar_valor_informado: true }))];
    const summary = summarizeShifts(context, [...linhasPlantoes, ...consultaRows], allMonths, surgeries.rows);
    // Cada consulta realizada (por dia e período) para detalhar a quantidade no relatório.
    const chaveDetalhe = (doctorName, hospitalName) => JSON.stringify([normalizeName(doctorName), hospitalKey(hospitalName)]);
    const consultasPorChave = new Map();
    for (const linha of consultaRows) {
      const key = chaveDetalhe(linha.doctor_name, linha.hospital);
      if (!consultasPorChave.has(key)) consultasPorChave.set(key, []);
      consultasPorChave.get(key).push({
        data: isoDate(linha.date),
        periodo: String(linha.shift_type || '').trim(),
        quantidade: Number(linha.quantidade_consultas) || 0,
        valorConsulta: Number(linha.valor_consulta) || 0,
        total: Number(linha.sum_value) || 0,
      });
    }
    const summaryDetalhado = summary.map(item => ({
      ...item,
      consultas: item.period === 'consultas'
        ? (consultasPorChave.get(chaveDetalhe(item.doctorName, item.hospitalName)) || []).sort((a, b) => a.data.localeCompare(b.data))
        : undefined,
    }));
    const views = financialViews(summary);
    // Com todos os meses os plantões já estão lidos: os meses saem deles, sem
    // mais uma leitura só para descobrir datas.
    const availableMonths = Array.from(new Set([
      ...dates.items.map(monthKeyOfDate),
      ...plantoesCompletos.map(shift => monthKeyOfDate(shift.date)),
      ...plantoesConsulta.map(shift => monthKeyOfDate(shift.date)),
    ].filter(Boolean))).sort().reverse();
    const nomesMedico = precisaNomes ? doctorNames.items : [...plantoesCompletos, ...plantoesConsulta].map(shift => shift.doctor_name);
    const nomesHospital = precisaNomes ? hospitalNames.items : [...plantoesCompletos, ...plantoesConsulta].map(shift => shift.hospital);
    // O detalhe do mês selecionado sai do mesmo cálculo de todos os meses: assim
    // o relatório não tem de pedir os dados todos outra vez.
    const mesDetalhe = allMonths && /^[0-9]{4}-[0-9]{2}$/.test(detailMonth) ? detailMonth : '';
    const reportsDoMes = mesDetalhe ? financialViews(summary.filter(item => item.monthKey === mesDetalhe)).reports : null;
    return Response.json({ summary: summaryDetalhado, ...views, reports: reportsDoMes || views.reports, monthlyReport: monthlyFinancialReport(summary, allMonths ? '' : `${year}-${String(month).padStart(2, '0')}`), availableMonths, doctorOptions: options(context.doctors, nomesMedico, 'full_name', normalizeName), hospitalOptions: options(context.hospitals, nomesHospital, 'name', hospitalKey) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}