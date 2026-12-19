import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readPages, normalizeName, hospitalKey, loadPricing, shiftCategory } from '../../shared/shiftPricing.ts';
import { casarConsultas, momentoDoRegisto } from '../../shared/consultasProcedimentos.ts';
import reconcileConsultationValues from '../../shared/reconcileConsultationValues.ts';

const mesmoValor = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;

export default async function(req) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Acesso não autorizado.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito ao financeiro.' }, { status: 403 });

    const { year, month, doctor = 'all', hospital = 'all', dryRun = false } = await req.json().catch(() => ({}));
    if (typeof dryRun !== 'boolean' || !Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12 || [doctor, hospital].some(v => typeof v !== 'string' || v.length > 200)) {
      return Response.json({ error: 'Filtros inválidos.' }, { status: 400 });
    }

    const mm = String(month).padStart(2, '0');
    const start = `${year}-${mm}-01`;
    const end = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    const janelaPlantao = { $or: [{ date: { $gte: start, $lte: end } }, { date: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] };
    const janelaProcedimento = { $or: [{ data: { $gte: start, $lte: end } }, { data: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] };

    const [shifts, procedimentos, context] = await Promise.all([
      readPages(client.entities.Shift, { $and: [{ period: 'consultas' }, janelaPlantao] }),
      readPages(client.entities.Procedimento, { $and: [{ tipo: 'Consulta' }, janelaProcedimento] }),
      loadPricing(client),
    ]);
    const { doctors, hospitals } = context;

    const doctorName = doctor === 'all' ? null : doctors.find(d => d.id === doctor)?.full_name || doctor;
    const hospitalName = hospital === 'all' ? null : hospitals.find(h => h.id === hospital)?.name || hospital;
    const doFiltro = (nomeMedico, nomeHospital) =>
      (!doctorName || normalizeName(nomeMedico) === normalizeName(doctorName)) &&
      (!hospitalName || hospitalKey(nomeHospital) === hospitalKey(hospitalName));

    const plantoes = shifts.filter(s => doFiltro(s.doctor_name, s.hospital));
    const consultas = procedimentos.filter(p => doFiltro(p.doctor_name, p.hospital_name));
    // Apenas alinha os pares que já existem: o plantão da agenda e o registo de
    // consulta são o mesmo atendimento, por isso nunca se cria um segundo.
    const { pares } = casarConsultas(plantoes, consultas);

    const { shiftUpdates, procedureUpdates } = reconcileConsultationValues(context, plantoes, consultas);
    if (dryRun) return Response.json({ dryRun: true, shiftUpdates, procedureUpdates, plantoes: plantoes.length, procedimentos: consultas.length });
    const tarefas = [];
    if (shiftUpdates.length) tarefas.push({ run: () => client.entities.Shift.bulkUpdate(shiftUpdates), count: shiftUpdates.length });
    if (procedureUpdates.length) tarefas.push({ run: () => client.entities.Procedimento.bulkUpdate(procedureUpdates), count: procedureUpdates.length });

    for (const { shift, procedimento } of pares) {
      if (shift.status === 'Pago' || shiftCategory(shift, 'consultas').startsWith('AMBULATORIO')) continue;
      const quantidade = Number(shift.quantidade_consultas) || 0;
      const valor = Number(shift.valor_consulta) || 0;
      const quantidadeProcedimento = Number(procedimento.quantidade) || 0;
      const valorProcedimento = Number(procedimento.valor) || 0;
      if (mesmoValor(quantidadeProcedimento, quantidade) && mesmoValor(valorProcedimento, valor)) continue;

      // O registo alterado mais recentemente manda: o procedimento corrige o
      // plantão, ou o plantão corrige o procedimento.
      if (momentoDoRegisto(procedimento) >= momentoDoRegisto(shift)) {
        tarefas.push({
          tipo: 'atualizado',
          run: () => client.entities.Shift.update(shift.id, {
            quantidade_consultas: quantidadeProcedimento,
            valor_consulta: valorProcedimento,
          }),
        });
      } else {
        tarefas.push({
          tipo: 'atualizado',
          run: () => client.entities.Procedimento.update(procedimento.id, {
            quantidade,
            valor,
            especialidade: shift.specialty || procedimento.especialidade || '',
          }),
        });
      }
    }

    let atualizados = 0;
    let falhas = 0;
    for (let i = 0; i < tarefas.length; i += 6) {
      const lote = tarefas.slice(i, i + 6);
      const resultados = await Promise.allSettled(lote.map(tarefa => tarefa.run()));
      resultados.forEach((resultado, index) => {
        const count = lote[index].count || 1;
        if (resultado.status === 'rejected') { falhas += count; return; }
        atualizados += count;
      });
    }

    return Response.json({
      atualizados,
      falhas,
      plantoes: plantoes.length,
      procedimentos: consultas.length,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}