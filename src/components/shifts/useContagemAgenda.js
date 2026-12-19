import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { categoriaDoPlantao } from '@/lib/categoriaPlantao';
import { horasDoRegisto } from '@/lib/shiftHours';
import { normalizarHospital, normalizarNome } from '@/lib/shiftFilters';

const acentos = { A: '[AÁÀÂÃÄ]', C: '[CÇ]', E: '[EÉÈÊË]', I: '[IÍÌÎÏ]', N: '[NÑ]', O: '[OÓÒÔÕÖ]', U: '[UÚÙÛÜ]' };
const expressaoNome = (value) => normalizarNome(value).split('').map(char => char === ' ' ? '\\s+' : acentos[char] || char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
const igualNome = (value) => ({ $regex: `^\\s*${expressaoNome(value)}\\s*$`, $options: 'i' });

function consultaAgenda(filters) {
  const { year, month, doctor, specialty, hospital, week, duration, type, payment } = filters;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const first = week === 'TODAS' ? 1 : Math.max(1, (Number(week) - 1) * 7 - offset + 1);
  const last = week === 'TODAS' ? lastDay : Math.min(lastDay, Number(week) * 7 - offset);
  const date = (day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const conditions = [{ date: { $gte: date(first), $lte: date(last) } }];
  if (doctor !== 'TODOS') conditions.push({ doctor_name: igualNome(doctor) });
  if (specialty !== 'TODAS') conditions.push({ specialty: igualNome(specialty) });
  if (hospital !== 'TODOS') {
    const names = normalizarHospital(hospital) === 'AMBULATORIO CONVENIO'
      ? ['AMBULATORIO', 'AMBULATORIO CONV', 'AMBULATORIO CONVENIO'] : [hospital];
    conditions.push({ $or: names.map(name => ({ hospital: igualNome(name) })) });
  }
  if (duration !== 'TODAS') {
    const periods = [{ period: igualNome(duration) }];
    if (duration === '12h') periods.push({ period: { $exists: false } }, { period: '' }, { period: null });
    conditions.push({ $or: periods });
  }
  if (type !== 'TODOS') conditions.push({ shift_type: igualNome(type) });
  if (payment !== 'TODOS') {
    const pattern = { $regex: expressaoNome(payment), $options: 'i' };
    conditions.push({ $or: [{ hospital: pattern }, { shift_type: pattern }] });
  }
  return { $and: conditions };
}

async function carregarContagem(filters) {
  // O servidor conta todos os registros do filtro, sem depender do limite da lista do calendário.
  const result = await base44.entities.Shift.aggregate({ query: consultaAgenda(filters), groupBy: ['hospital', 'period', 'shift_type'] });
  if (result.truncated) throw new Error('Selecione um médico ou hospital para conferir a contagem completa.');
  const counts = { plantoes: 0, consultas: 0, ambulatorios: 0, cirurgias: 0 };
  const durations = new Map();
  let hours = 0;
  for (const row of result.rows) {
    const category = categoriaDoPlantao(row);
    const quantity = Number(row.count) || 0;
    counts[category] += quantity;
    // Consultas, ambulatórios e cirurgias permanecem na agenda, mas nunca viram plantões.
    if (category !== 'plantoes') continue;
    const duration = horasDoRegisto(row);
    durations.set(duration, (durations.get(duration) || 0) + quantity);
    hours += duration * quantity;
  }
  return { counts, hours, equivalent: Math.round(hours / 12 * 100) / 100, durations: [...durations].sort((a, b) => a[0] - b[0]) };
}

export default function useContagemAgenda(user, filters) {
  return useQuery({
    queryKey: ['shifts', user?.email, 'contagem-por-categoria-v1', filters],
    queryFn: () => carregarContagem(filters),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}