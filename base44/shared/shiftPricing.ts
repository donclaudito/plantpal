export const normalizeName = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const HOSPITAL_ALIASES = {
  'AMBULATORIO': 'AMBULATORIO CONVENIO',
  'AMBULATORIO CONV': 'AMBULATORIO CONVENIO',
  'AMBULATORIO CONVENIO': 'AMBULATORIO CONVENIO',
};
export const hospitalKey = (value) => {
  const name = normalizeName(value);
  return HOSPITAL_ALIASES[name] || name;
};
export const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Rótulos equivalentes do mesmo turno (Diurno, Diurno manhã, Diurno tarde,
// Parcial) contam como a mesma categoria financeira. A duração continua a ser
// lida do campo `period`, por isso 6h e 12h nunca se misturam.
export const shiftTypeKey = (value) => {
  const tipo = normalizeName(value);
  if (!tipo) return '';
  if (tipo.includes('AMBULATORIO')) return tipo.includes('CONVENIO') ? 'AMBULATORIO CONVENIO' : 'AMBULATORIO SUS';
  if (tipo.includes('CIRURGIA')) return 'CIRURGIA';
  if (tipo.includes('CONSULTA')) return 'CONSULTAS';
  if (tipo.includes('RETAGUARDA')) return 'RETAGUARDA';
  if (tipo.includes('COORDENADOR')) return 'COORDENADOR';
  if (tipo.includes('PROFESSOR')) return 'PROFESSOR';
  if (tipo.includes('24')) return '24H';
  if (tipo.includes('NOTURN') || tipo.includes('NOITE')) return 'NOTURNO';
  if (tipo.includes('DIURN') || tipo.includes('MANHA') || tipo.includes('TARDE') || tipo.includes('PARCIAL')) return 'DIURNO';
  return tipo;
};
export const periodKey = (value) => String(value || '').trim().toLowerCase();
// Categoria financeira do registo: um período de consultas é sempre consultas,
// seja qual for o tipo escrito no plantão. O ambulatório é a exceção: mantém a
// unidade (SUS ou Convênio), porque é contado à parte das consultas.
export const shiftCategory = (shift, period = '') => {
  const normalized = periodKey(period || shift?.period);
  const tipo = shiftTypeKey(shift?.shift_type);
  if (tipo === 'AMBULATORIO SUS' || tipo === 'AMBULATORIO CONVENIO') return tipo;
  if (normalized === 'consultas') {
    // Um período de consultas feito numa unidade de ambulatório pertence ao
    // ambulatório (SUS ou Convênio), mesmo que o tipo só diga "consultas".
    const unidade = hospitalKey(shift?.hospital);
    if (unidade.includes('AMBULATORIO')) return unidade.includes('CONVENIO') ? 'AMBULATORIO CONVENIO' : 'AMBULATORIO SUS';
    return 'CONSULTAS';
  }
  return tipo || 'PLANTAO';
};
const SHIFT_CATEGORY_LABELS = {
  DIURNO: 'Diurno',
  NOTURNO: 'Noturno',
  '24H': '24h',
  CONSULTAS: 'Consultas',
  CIRURGIA: 'Cirurgia',
  'AMBULATORIO SUS': 'Ambulatório SUS',
  'AMBULATORIO CONVENIO': 'Ambulatório Convênio',
  RETAGUARDA: 'Retaguarda',
  COORDENADOR: 'Coordenador',
  PROFESSOR: 'Professor',
  PLANTAO: 'Plantão',
};
export const shiftCategoryLabel = (key) => SHIFT_CATEGORY_LABELS[key] || 'Plantão';
export function twelveHourWeight(period) {
  const hours = { '1h': 1, '2h': 2, '3h': 3, '4h': 4, '5h': 5, '6h': 6, '12h': 12, '24h': 24 }[String(period || '12h').trim().toLowerCase()];
  return hours ? Math.round((hours / 12) * 1000) / 1000 : 1;
}
export async function readPages(entity, query = {}, sort = '-updated_date') {
  const records = [];
  let cursor;
  do {
    const page = await entity.filter(query, { sort, limit: 500, cursor });
    records.push(...page.items);
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return records;
}
export async function readDistinct(entity, field) {
  const items = [];
  let cursor;
  do {
    const page = await entity.list({ distinct: field, limit: 500, cursor });
    items.push(...page.items);
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return { items };
}
export async function loadPricing(client) {
  const [rates, discounts, doctors, hospitals] = await Promise.all([
    readPages(client.entities.ConfiguracaoPlantao), readPages(client.entities.ConfiguracaoDesconto),
    readPages(client.entities.Doctor, {}, 'full_name'), readPages(client.entities.Hospital, {}, 'name')
  ]);
  return { rates, discounts, doctors, hospitals };
}
export function resolveParties(context, shift) {
  const doctor = context.doctors.find(d => d.id === shift.doctor_id) || context.doctors.find(d => normalizeName(d.full_name) === normalizeName(shift.doctor_name));
  const hospital = context.hospitals.find(h => h.id === shift.hospital_id) || context.hospitals.find(h => hospitalKey(h.name) === hospitalKey(shift.hospital));
  return { doctorId: doctor?.id || shift.doctor_id || '', hospitalId: hospital?.id || '', doctorName: doctor?.full_name || shift.doctor_name, hospitalName: hospital?.name || shift.hospital };
}
export const AMBULATORIO_GROUP = 'AMBULATORIO';
export const hospitalGroup = (value) => (normalizeName(value).includes('AMBUL') ? AMBULATORIO_GROUP : normalizeName(value));

// SUS e Convênio têm tabelas e descontos próprios. Uma configuração sem
// hospital é global; uma configuração de outra unidade nunca se aplica.
export const hospitalMatch = (config, hospitalId, hospitalName = '', context = null) => {
  if (!config.hospital_id) return 0;
  if (config.hospital_id === hospitalId) return 3;
  const configHospital = context?.hospitals?.find(h => h.id === config.hospital_id);
  return configHospital && hospitalName && hospitalKey(configHospital.name) === hospitalKey(hospitalName) ? 3 : 0;
};

export const appliesTo = (config, doctorId, hospitalId, hospitalName = '', context = null) => {
  if (config.doctor_id && config.doctor_id !== doctorId) return false;
  if (!config.hospital_id) return true;
  return hospitalMatch(config, hospitalId, hospitalName, context) > 0;
};
export function periodValue(config, period) {
  if (config.tipo_calculo === 'por_periodo') return money(config.valor_periodo);
  const field = { '6h': 'valor_6h', '12h': 'valor_12h', 'mais tarde': 'valor_12h', retaguarda: 'valor_retaguarda', coordenador: 'valor_coordenador', professor: 'valor_professor' }[String(period || '12h').trim().toLowerCase()];
  return field ? money(config[field]) : 0;
}
export const consultationPeriod = (shift) => {
  const type = normalizeName(shift?.shift_type);
  if (type.includes('MANHA')) return 'manha';
  if (type.includes('TARDE')) return 'tarde';
  return null;
};
export function consultationUnitValue(config, shift) {
  if (!config) return 0;
  const field = { manha: 'valor_consulta_manha', tarde: 'valor_consulta_tarde' }[consultationPeriod(shift)];
  return field ? money(config[field]) : 0;
}
// Valor por consulta configurado para a unidade, mesmo quando o tipo do plantão
// não diz manhã nem tarde — é o caso do Ambulatório SUS, cujo dia é pago pelas
// consultas realizadas vezes este valor.
export function consultationFallbackValue(config) {
  if (!config) return 0;
  return money(config.valor_consulta_manha) || money(config.valor_consulta_tarde);
}
export function quoteSurgeries(context, row) {
  const parties = resolveParties(context, row);
  const rank = c => (c.doctor_id ? 2 : 0) + hospitalMatch(c, parties.hospitalId, parties.hospitalName, context);
  const rate = context.rates
    .filter(c => c.tipo_calculo === 'por_cirurgia' && appliesTo(c, parties.doctorId, parties.hospitalId, parties.hospitalName, context))
    .sort((a, b) => rank(b) - rank(a) || String(b.updated_date).localeCompare(String(a.updated_date)))[0];
  if (!rate) return null;
  const baseValue = money(rate.valor_cirurgia);
  const details = context.discounts.filter(d => d.tipo_desconto === 'percentual' && appliesTo(d, parties.doctorId, parties.hospitalId, parties.hospitalName, context)).map(d => ({ descricao: d.descricao, tipo: d.tipo_desconto, valor_config: d.valor_desconto, valor_calculado: money(baseValue * d.valor_desconto / 100) }));
  const discountValue = money(details.reduce((total, d) => total + d.valor_calculado, 0));
  return { ...parties, configurationId: rate.id, baseValue, discountValue, value: money(Math.max(0, baseValue - discountValue)), details };
}
export function quoteShift(context, shift, porDia = false) {
  const parties = resolveParties(context, shift);
  const candidates = context.rates.filter(c => appliesTo(c, parties.doctorId, parties.hospitalId, parties.hospitalName, context)).sort((a, b) => {
    const score = c => (c.doctor_id ? 2 : 0) + hospitalMatch(c, parties.hospitalId, parties.hospitalName, context) * (c.tipo_calculo === 'por_periodo' ? 4 : 1);
    return score(b) - score(a) || String(b.updated_date).localeCompare(String(a.updated_date));
  });
  const rate = candidates.find(c => c.tipo_calculo === 'por_periodo' || periodValue(c, shift.period) > 0);
  const manual = shift.usar_valor_informado === true && Number.isFinite(shift.valor_bruto_informado) && shift.valor_bruto_informado >= 0;
  const consultations = rate?.tipo_calculo === 'por_periodo';
  // Um dia de consultas vale pelas consultas feitas nesse dia, mesmo quando a
  // tabela da unidade é de outro tipo (por plantão ou por cirurgia).
  const diaDeConsultas = periodKey(shift.period) === 'consultas';
  const porConsulta = consultations || diaDeConsultas;
  const quantity = porConsulta ? Math.max(0, Number(shift.quantidade_consultas) || 0) : 0;
  // Ambulatórios (SUS e Convênio): o dia vale sempre as consultas atendidas
  // vezes o valor unitário configurado para a unidade, mesmo que o registo
  // traga outro valor.
  const ambulatorio = shiftCategory(shift, shift.period).startsWith('AMBULATORIO');
  const valorConfigurado = ambulatorio ? consultationUnitValue(rate, shift) || consultationFallbackValue(rate) : 0;
  const unitValue = porConsulta ? valorConfigurado || money(shift.valor_consulta) || consultationUnitValue(rate, shift) || (porDia ? consultationFallbackValue(rate) : 0) : 0;
  const consultationsBase = quantity > 0 && unitValue > 0 ? money(quantity * unitValue) : 0;
  // Um bruto antigo informado não pode substituir quantidade × tabela da unidade.
  const baseValue = ambulatorio && porConsulta ? consultationsBase : manual ? money(shift.valor_bruto_informado) : porDia && diaDeConsultas ? consultationsBase : consultationsBase > 0 ? consultationsBase : rate ? periodValue(rate, shift.period) : money(shift.value);
  const details = rate || manual ? context.discounts.filter(d => d.tipo_desconto === 'percentual' && appliesTo(d, parties.doctorId, parties.hospitalId, parties.hospitalName, context)).map(d => ({ descricao: d.descricao, tipo: d.tipo_desconto, valor_config: d.valor_desconto, valor_calculado: money(baseValue * d.valor_desconto / 100) })) : [];
  const discountValue = money(details.reduce((total, d) => total + d.valor_calculado, 0));
  return { ...parties, configured: !!rate, manual, billingMode: rate?.tipo_calculo || 'por_plantao', configurationId: rate?.id || null, estimatedBaseValue: rate ? periodValue(rate, shift.period) : 0, baseValue, discountValue, value: money(Math.max(0, baseValue - discountValue)), details, consultations, quantity, unitValue, consultationPeriod: consultationPeriod(shift) };
}