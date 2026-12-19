import { quoteShift, shiftCategory, money } from './shiftPricing.ts';
import { casarConsultas, linhaDoProcedimento, linhaDoPlantao, chaveConsulta, periodoDoProcedimento } from './consultasProcedimentos.ts';

export default function reconcileConsultationValues(context, shifts, procedures) {
  const shiftUpdates = [], procedureUpdates = [];
  const { pares, plantoesSemProcedimento } = casarConsultas(shifts, procedures);
  const paid = new Set(shifts.filter(s => s.status === 'Pago').map(s => chaveConsulta(s.doctor_name, s.hospital, s.date)));
  const updateShift = (shift, line) => {
    if (shift.status === 'Pago') return;
    const quote = quoteShift(context, line, true);
    const ambulatory = shiftCategory(line, 'consultas').startsWith('AMBULATORIO');
    const patch = { quantidade_consultas: line.quantidade_consultas, valor_consulta: quote.unitValue };
    if (ambulatory) Object.assign(patch, { value: quote.value, valor_bruto_informado: quote.baseValue });
    if (Object.entries(patch).some(([key, value]) => money(shift[key]) !== money(value))) shiftUpdates.push({ id: shift.id, ...patch });
  };
  for (const { shift, procedimento } of pares) {
    if (paid.has(chaveConsulta(shift.doctor_name, shift.hospital, shift.date)) || !shiftCategory(shift, 'consultas').startsWith('AMBULATORIO')) continue;
    const line = linhaDoProcedimento(procedimento, shift);
    updateShift(shift, line);
    if (Number(procedimento.quantidade) !== line.quantidade_consultas) procedureUpdates.push({ id: procedimento.id, quantidade: line.quantidade_consultas });
  }
  for (const shift of plantoesSemProcedimento) {
    if (shiftCategory(shift, 'consultas').startsWith('AMBULATORIO')) updateShift(shift, linhaDoPlantao(shift));
  }
  for (const procedure of procedures) {
    if (paid.has(chaveConsulta(procedure.doctor_name, procedure.hospital_name, procedure.data))) continue;
    const line = { doctor_name: procedure.doctor_name, hospital: procedure.hospital_name, shift_type: periodoDoProcedimento(procedure), period: 'consultas', quantidade_consultas: Number(procedure.quantidade) || 0, valor_consulta: Number(procedure.valor) || 0 };
    const quote = quoteShift(context, line, true);
    if (!shiftCategory(line, 'consultas').startsWith('AMBULATORIO') || !quote.configured) continue;
    if (money(procedure.valor) !== quote.unitValue) {
      const patch = procedureUpdates.find(p => p.id === procedure.id);
      if (patch) patch.valor = quote.unitValue;
      else procedureUpdates.push({ id: procedure.id, valor: quote.unitValue });
    }
  }
  return { shiftUpdates, procedureUpdates };
}