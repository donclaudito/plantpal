import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPricing, readDistinct, quoteShift, resolveParties, hospitalKey, normalizeName, money, shiftCategory } from '../../shared/shiftPricing.ts';

export default async function(req) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Acesso não autorizado.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Somente administradores podem sincronizar os valores.' }, { status: 403 });
    const { configId } = await req.json().catch(() => ({}));
    if (typeof configId !== 'string' || !/^[a-f0-9]{24}$/.test(configId)) return Response.json({ error: 'Configuração inválida.' }, { status: 400 });
    const context = await loadPricing(client);
    const config = context.rates.find(c => c.id === configId);
    if (!config) return Response.json({ error: 'Configuração não encontrada.' }, { status: 404 });
    const query = { status: 'Realizado' };
    let hospitalIds = [];
    if (config.hospital_id) {
      const hospital = context.hospitals.find(h => h.id === config.hospital_id);
      if (!hospital) return Response.json({ error: 'Hospital da configuração não encontrado.' }, { status: 400 });
      // Atualiza somente a unidade desta tabela, sem misturar SUS e Convênio.
      hospitalIds = [hospital.id];
      const { items: names } = await readDistinct(client.entities.Shift, 'hospital');
      query.hospital = { $in: names.filter(name => hospitalIds.includes(context.hospitals.find(h => hospitalKey(h.name) === hospitalKey(name))?.id)) };
    }
    if (config.doctor_id) {
      const doctor = context.doctors.find(d => d.id === config.doctor_id);
      const { items: names } = await readDistinct(client.entities.Shift, 'doctor_name');
      query.$or = [{ doctor_id: config.doctor_id }, { doctor_name: { $in: names.filter(name => doctor && normalizeName(name) === normalizeName(doctor.full_name)) } }];
    }
    let cursor;
    let updated = 0;
    do {
      const page = await client.entities.Shift.filter(query, { sort: 'created_date', limit: 200, cursor });
      const changes = [];
      for (const shift of page.items) {
        const ambulatorio = shiftCategory(shift, shift.period).startsWith('AMBULATORIO');
        if (shift.usar_valor_informado === true && !ambulatorio) continue;
        const parties = resolveParties(context, shift);
        if ((config.doctor_id && parties.doctorId !== config.doctor_id) || (hospitalIds.length > 0 && !hospitalIds.includes(parties.hospitalId))) continue;
        const quote = quoteShift(context, shift);
        const period = quote.billingMode === 'por_periodo' ? 'consultas' : shift.period;
        const patch = { value: quote.value, period, ...(ambulatorio ? { valor_consulta: quote.unitValue, valor_bruto_informado: quote.baseValue } : {}) };
        if (quote.configured && Object.entries(patch).some(([key, value]) => shift[key] !== value)) changes.push({ id: shift.id, ...patch });
      }
      if (changes.length) {
        await client.entities.Shift.bulkUpdate(changes);
        updated += changes.length;
      }
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
    return Response.json({ updated, message: 'Valores sincronizados com a tabela da unidade. Plantões pagos foram preservados; ambulatórios usam quantidade × valor configurado.' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}