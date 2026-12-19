import { quoteShift, quoteSurgeries, appliesTo, hospitalKey, normalizeName, money, periodKey, shiftCategory, shiftCategoryLabel } from './shiftPricing.ts';
import { financialTotals } from './financialTotals.ts';

export function monthKeyOfDate(date) {
  const value = String(date || '');
  if (/^[0-9]{4}-[0-9]{2}/.test(value)) return value.slice(0, 7);
  const parts = value.split('/');
  return parts.length === 3 ? `${parts[2]}-${parts[1]}` : '';
}

export function summarizeShifts(context, rows, allMonths, surgeryRows = []) {
  const grouped = new Map();
  for (const row of surgeryRows) {
    const quote = quoteSurgeries(context, { doctor_name: row.doctor_name, hospital: row.hospital_name });
    if (!quote) continue;
    const monthKey = allMonths ? monthKeyOfDate(row.data) : '';
    const key = JSON.stringify([quote.doctorId || normalizeName(row.doctor_name), quote.hospitalId || hospitalKey(row.hospital_name), 'cirurgias', monthKey]);
    if (!grouped.has(key)) grouped.set(key, { doctorId: quote.doctorId, hospitalId: quote.hospitalId, doctorName: quote.doctorName, hospitalName: quote.hospitalName, period: 'cirurgias', shiftType: 'CIRURGIA', shiftTypeLabel: 'Cirurgia', monthKey, quantity: 0, grossValue: 0, discountValue: 0, netValue: 0, discountDetails: [] });
    const item = grouped.get(key);
    item.quantity += row.count;
    item.grossValue += money(quote.baseValue * row.count);
    item.discountValue += money(quote.discountValue * row.count);
    for (const detail of quote.details) {
      const existing = item.discountDetails.find(d => d.descricao === detail.descricao && d.tipo === detail.tipo && d.valor_config === detail.valor_config);
      if (existing) existing.valor_calculado = money(existing.valor_calculado + detail.valor_calculado * row.count);
      else item.discountDetails.push({ ...detail, valor_calculado: money(detail.valor_calculado * row.count) });
    }
  }
  for (const row of rows) {
    const quote = quoteShift(context, { ...row, value: 0 }, true);
    const multiplier = row.count;
    const period = quote.billingMode === 'por_periodo' ? 'consultas' : periodKey(row.period) || '12h';
    const shiftType = shiftCategory(row, period);
    const monthKey = allMonths ? monthKeyOfDate(row.date) : '';
    const key = JSON.stringify([quote.doctorId || normalizeName(row.doctor_name), quote.hospitalId || hospitalKey(row.hospital), shiftType, period, monthKey]);
    if (!grouped.has(key)) grouped.set(key, { doctorId: quote.doctorId, hospitalId: quote.hospitalId, doctorName: quote.doctorName, hospitalName: quote.hospitalName, period, shiftType, shiftTypeLabel: shiftCategoryLabel(shiftType), monthKey, quantity: 0, consultationsQuantity: 0, consultationUnitValues: [], grossValue: 0, discountValue: 0, netValue: 0, discountDetails: [] });
    const item = grouped.get(key);
    // Quantidade é o número real de plantões (um de 6h conta como um), para
    // bater com o que aparece na agenda.
    item.quantity = money(item.quantity + row.count);
    if (period === 'consultas') {
      item.consultationsQuantity = money(item.consultationsQuantity + (Number(row.quantidade_consultas) || 0) * multiplier);
      const unitValue = money(quote.unitValue || row.valor_consulta);
      if (unitValue > 0 && !item.consultationUnitValues.includes(unitValue)) item.consultationUnitValues.push(unitValue);
    }
    item.grossValue += quote.configured || quote.manual ? money(quote.baseValue * multiplier) : money(row.sum_value);
    item.discountValue += money(quote.discountValue * multiplier);
    for (const detail of quote.details) {
      const existing = item.discountDetails.find(d => d.descricao === detail.descricao && d.tipo === detail.tipo && d.valor_config === detail.valor_config);
      if (existing) existing.valor_calculado = money(existing.valor_calculado + detail.valor_calculado * multiplier);
      else item.discountDetails.push({ ...detail, valor_calculado: money(detail.valor_calculado * multiplier) });
    }
  }
  const summary = Array.from(grouped.values());
  // Descontos fixos valem uma vez por médico/hospital/mês e só quando há valor a
  // receber. Sem essa condição, médicos sem tabela de valores ficavam com
  // líquido negativo (desconto fixo aplicado sobre um bruto de zero).
  const groupsByKey = new Map();
  for (const item of summary) {
    const key = JSON.stringify([item.doctorId || normalizeName(item.doctorName), item.hospitalId || hospitalKey(item.hospitalName), item.monthKey]);
    if (!groupsByKey.has(key)) groupsByKey.set(key, []);
    groupsByKey.get(key).push(item);
  }
  for (const items of groupsByKey.values()) {
    const target = items.reduce((best, item) => (item.grossValue > (best ? best.grossValue : 0) ? item : best), null);
    if (!target) continue;
    for (const d of context.discounts.filter(d => d.tipo_desconto === 'valor_fixo' && appliesTo(d, target.doctorId, target.hospitalId, target.hospitalName, context))) {
      target.discountValue += Number(d.valor_desconto) || 0;
      target.discountDetails.push({ descricao: d.descricao, tipo: d.tipo_desconto, valor_config: d.valor_desconto, valor_calculado: d.valor_desconto });
    }
  }
  for (const item of summary) {
    item.quantity = money(item.quantity);
    item.grossValue = money(item.grossValue);
    item.discountValue = money(item.discountValue);
    item.netValue = money(item.grossValue - item.discountValue);
  }
  return summary;
}

export function financialViews(summary) {
  const hospitals = new Map(), doctors = new Map(), pairs = new Map();
  // Os totais saem da função única de cálculo (financialTotals), a mesma que
  // gera o relatório mensal. `quantity` continua a ser o total de registos.
  const canon = financialTotals(summary);
  const totals = {
    quantity: money(canon.registrosPlantoes + canon.consultas + canon.ambulatorios + canon.cirurgias),
    plantoes: canon.registrosPlantoes,
    plantoesEquivalentes12h: canon.plantoesEquivalentes12h,
    plantoes6h: canon.plantoes6h,
    plantoes12h: canon.plantoes12h,
    consultas: canon.consultas,
    ambulatorios: canon.ambulatorios,
    ambulatoriosSus: canon.ambulatoriosSus,
    ambulatoriosConvenio: canon.ambulatoriosConvenio,
    cirurgias: canon.cirurgias,
    grossValue: canon.grossValue,
    discountValue: canon.discountValue,
    netValue: canon.netValue,
  };
  const empty = () => ({ numPlantoes: 0, valorBruto: 0, valorDescontos: 0, valorLiquido: 0 });
  const add = (target, item) => {
    target.numPlantoes += item.quantity;
    target.valorBruto = money(target.valorBruto + item.grossValue);
    target.valorDescontos = money(target.valorDescontos + item.discountValue);
    target.valorLiquido = money(target.valorLiquido + item.netValue);
  };
  for (const item of summary) {
    const hk = item.hospitalId || hospitalKey(item.hospitalName), dk = item.doctorId || normalizeName(item.doctorName);
    if (!hospitals.has(hk)) hospitals.set(hk, { ...empty(), name: item.hospitalName, members: new Set() });
    if (!doctors.has(dk)) doctors.set(dk, { ...empty(), name: item.doctorName, members: new Set() });
    const h = hospitals.get(hk), d = doctors.get(dk);
    h.members.add(dk); d.members.add(hk); add(h, item); add(d, item);
    const pk = JSON.stringify([dk, hk, item.monthKey]);
    if (!pairs.has(pk)) {
      const [year, month] = item.monthKey ? item.monthKey.split('-').map(Number) : [0, 0];
      const mesDeposito = month ? `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}` : '';
      pairs.set(pk, { ...empty(), doctor: item.doctorName, hospital: item.hospitalName, doctorId: item.doctorId, doctorName: item.doctorName, hospitalId: item.hospitalId, hospitalName: item.hospitalName, mesCompetencia: item.monthKey, mesDeposito, descontosDetalhados: [] });
    }
    const pair = pairs.get(pk); add(pair, item);
    for (const detail of item.discountDetails) {
      const previous = pair.descontosDetalhados.find(d => d.descricao === detail.descricao && d.tipo === detail.tipo && d.valor_config === detail.valor_config);
      if (previous) previous.valor_calculado = money(previous.valor_calculado + detail.valor_calculado);
      else pair.descontosDetalhados.push({ ...detail });
    }
  }
  return { totals, deposits: Array.from(pairs.values()), reports: { totals: { bruto: totals.grossValue, descontos: totals.discountValue, liquido: totals.netValue, numShifts: totals.quantity }, byHospital: Array.from(hospitals.values(), ({ members, ...h }) => ({ ...h, doctorCount: members.size })), byDoctor: Array.from(doctors.values(), ({ members, ...d }) => ({ ...d, hospitalCount: members.size })), byDoctorHospital: Array.from(pairs.values()) } };
}