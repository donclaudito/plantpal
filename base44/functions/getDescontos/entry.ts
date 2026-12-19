import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPricing, readDistinct, readPages, hospitalKey, normalizeName, money, quoteShift, shiftCategory, shiftCategoryLabel } from '../../shared/shiftPricing.ts';
import { isoDate } from '../../shared/consultasProcedimentos.ts';
import { monthKeyOfDate } from '../../shared/shiftSummaries.ts';

// Só o que está escrito na descrição do desconto decide se é tributo. Nada é
// deduzido a partir de percentagens, do nome do hospital ou do tipo de plantão.
const TRIBUTOS = ['IMPOSTO', 'IMPOSTOS', 'IR', 'IRRF', 'INSS', 'ISS', 'CSLL', 'PIS', 'COFINS', 'TRIBUTO', 'TRIBUTOS', 'DARF', 'SIMPLES', 'PREVIDENCIA', 'RETENCAO'];

const categoriaDoDesconto = (descricao) => {
  const nome = normalizeName(descricao);
  if (!nome) return 'nao_informado';
  const partes = nome.split(/[^A-Z0-9]+/).filter(Boolean);
  const tributo = partes.some(p => TRIBUTOS.includes(p) || p.startsWith('IMPOSTO') || p.startsWith('RETENC'));
  return tributo ? 'tributo' : 'outro';
};

const totalDosDescontos = (descontos) => money(descontos.reduce((soma, d) => soma + (Number(d.valor) || 0), 0));

const mesDoRegisto = (valor) => monthKeyOfDate(isoDate(valor));

const descontosDoDeposito = (deposito) => {
  const detalhes = Array.isArray(deposito.descontos_detalhados) ? deposito.descontos_detalhados : [];
  return detalhes.map(d => ({
    descricao: String(d.descricao || '').trim(),
    tipo: d.tipo || 'nao_informado',
    valorConfig: Number(d.valor_config) || 0,
    valor: money(d.valor_calculado),
    categoria: categoriaDoDesconto(d.descricao),
  }));
};

const itemDoPlantao = (context, shift) => {
  const quote = quoteShift(context, shift);
  const manual = shift.usar_valor_informado === true;
  // Sem tabela de valores nem valor bruto informado, o plantão só tem o valor
  // registado (que é líquido). Nesse caso bruto e descontos não são conhecidos.
  const temTabela = quote.configured === true;
  const registado = money(shift.value);
  const faltando = [];
  let bruto = null;
  let liquido = null;
  let descontos = [];

  if (manual) {
    bruto = money(shift.valor_bruto_informado);
    liquido = registado;
    const diferenca = money(Math.max(0, bruto - registado));
    if (diferenca > 0) {
      descontos = [{ descricao: 'Desconto não discriminado no registo', tipo: 'nao_informado', valorConfig: 0, valor: diferenca, categoria: 'nao_informado' }];
      faltando.push('Este plantão tem bruto e líquido registados, mas o desconto não está discriminado por tipo.');
    }
  } else if (temTabela) {
    bruto = money(quote.baseValue);
    descontos = (quote.details || []).map(d => ({
      descricao: String(d.descricao || '').trim(),
      tipo: d.tipo,
      valorConfig: Number(d.valor_config) || 0,
      valor: money(d.valor_calculado),
      categoria: categoriaDoDesconto(d.descricao),
    }));
    liquido = money(Math.max(0, bruto - totalDosDescontos(descontos)));
    if (descontos.length === 0) faltando.push('Nenhum desconto ou tributo está registado para este plantão.');
  } else {
    faltando.push(`Sem tabela de valores e sem bruto informado: bruto e descontos não informados. Valor registado no plantão: ${registado.toFixed(2)}.`);
  }

  if (descontos.some(d => !d.descricao)) faltando.push('Há um desconto sem descrição registada.');

  const pago = normalizeName(shift.status) === 'PAGO';
  return {
    id: `plantao:${shift.id}`,
    origem: 'plantao',
    data: isoDate(shift.date),
    competencia: mesDoRegisto(shift.date),
    descricao: `${shiftCategoryLabel(shiftCategory(shift, shift.period))}${shift.shift_type ? ` · ${shift.shift_type}` : ''}`,
    detalhe: String(shift.period || ''),
    doctor: String(shift.doctor_name || ''),
    fontePagadora: String(shift.hospital || ''),
    bruto,
    valorRegistado: registado,
    descontosInformados: manual || temTabela,
    descontos,
    totalDescontado: totalDosDescontos(descontos),
    liquido,
    situacao: pago ? 'recebido' : 'previsto',
    valorRecebido: pago ? liquido : null,
    faltando,
  };
};

const itemDoProcedimento = (procedimento) => {
  const quantidade = Number(procedimento.quantidade) || 1;
  const valor = Number(procedimento.valor);
  const temValor = Number.isFinite(valor);
  const bruto = temValor ? money(valor * quantidade) : null;
  const faltando = [];
  if (!temValor) faltando.push('Procedimento sem valor registado.');
  faltando.push('Nenhum desconto ou tributo está registado neste procedimento: o líquido não pode ser confirmado.');
  return {
    id: `procedimento:${procedimento.id}`,
    origem: 'procedimento',
    data: isoDate(procedimento.data),
    competencia: mesDoRegisto(procedimento.data),
    descricao: [procedimento.tipo, procedimento.descricao].filter(Boolean).join(' · '),
    detalhe: String(procedimento.tipo_pagamento || ''),
    doctor: String(procedimento.doctor_name || ''),
    fontePagadora: String(procedimento.hospital_name || ''),
    bruto,
    descontosInformados: false,
    descontos: [],
    totalDescontado: 0,
    liquido: null,
    situacao: 'previsto',
    valorRecebido: null,
    faltando,
  };
};

const itemDoDeposito = (deposito) => {
  const descontos = descontosDoDeposito(deposito);
  const total = money(Number(deposito.valor_descontos) || totalDosDescontos(descontos));
  const bruto = Number.isFinite(Number(deposito.valor_bruto)) ? money(deposito.valor_bruto) : null;
  const liquido = Number.isFinite(Number(deposito.valor_liquido)) ? money(deposito.valor_liquido) : null;
  const pago = normalizeName(deposito.status) === 'PAGO';
  const recebido = deposito.valor_pago === null || deposito.valor_pago === undefined || deposito.valor_pago === ''
    ? null
    : money(deposito.valor_pago);
  const faltando = [];
  if (descontos.length === 0 && total > 0) faltando.push('O total descontado está registado, mas os descontos não estão discriminados.');
  if (descontos.some(d => !d.descricao)) faltando.push('Há um desconto sem descrição registada.');
  if (pago && recebido === null) faltando.push('Depósito marcado como pago, mas sem valor efetivamente recebido registado.');
  if (recebido !== null && liquido !== null && money(recebido - liquido) !== 0) faltando.push('O valor recebido é diferente do líquido previsto neste depósito.');
  return {
    id: `deposito:${deposito.id}`,
    origem: 'deposito',
    data: '',
    competencia: String(deposito.mes_competencia || ''),
    descricao: `Depósito · competência ${deposito.mes_competencia || 'não informada'}${deposito.mes_deposito ? ` · pago em ${deposito.mes_deposito}` : ''}`,
    detalhe: String(deposito.status || ''),
    doctor: String(deposito.doctor_name || ''),
    fontePagadora: String(deposito.hospital_name || ''),
    bruto,
    descontosInformados: descontos.length > 0 || total === 0,
    descontos,
    totalDescontado: total,
    liquido,
    situacao: pago ? 'recebido' : 'previsto',
    valorRecebido: recebido,
    faltando,
  };
};

const somar = (itens, campo) => money(itens.reduce((soma, item) => soma + (Number(item[campo]) || 0), 0));
const somarDescontos = (itens, categoria) => money(itens.reduce(
  (soma, item) => soma + item.descontos.filter(d => d.categoria === categoria).reduce((s, d) => s + (Number(d.valor) || 0), 0),
  0,
));

export default async function (req) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(e => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Acesso não autorizado.' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito ao financeiro.' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { year, month, hospital = 'all', origem = 'todos' } = body;
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
      return Response.json({ error: 'Mês inválido.' }, { status: 400 });
    }
    if (!['todos', 'plantoes', 'procedimentos', 'depositos'].includes(origem) || typeof hospital !== 'string' || hospital.length > 200) {
      return Response.json({ error: 'Filtros inválidos.' }, { status: 400 });
    }

    const mm = String(month).padStart(2, '0');
    const inicio = `${year}-${mm}-01`;
    const fim = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    const competencia = `${year}-${mm}`;
    const intervalo = (campo) => ({ $or: [{ [campo]: { $gte: inicio, $lte: fim } }, { [campo]: { $regex: `^[0-9]{2}/${mm}/${year}$` } }] });

    const [context, shifts, procedimentos, depositos] = await Promise.all([
      loadPricing(client),
      readPages(client.entities.Shift, intervalo('date')),
      readPages(client.entities.Procedimento, intervalo('data')),
      readPages(client.entities.Deposit, { mes_competencia: competencia }),
    ]);
    const [datasPlantao, datasProcedimento, competencias] = await Promise.all([
      readDistinct(client.entities.Shift, 'date'),
      readDistinct(client.entities.Procedimento, 'data'),
      readDistinct(client.entities.Deposit, 'mes_competencia'),
    ]);

    const mesmoHospital = (nome) => hospital === 'all' || hospitalKey(nome) === hospitalKey(hospital);
    const querPlantao = origem === 'todos' || origem === 'plantoes';
    const querProcedimento = origem === 'todos' || origem === 'procedimentos';
    const querDeposito = origem === 'todos' || origem === 'depositos';

    const itens = [];
    if (querPlantao) {
      // Períodos de consultas entram pelos procedimentos registados, para o
      // mesmo atendimento não ser contado duas vezes.
      shifts
        .filter(s => normalizeName(s.status) !== 'CANCELADO' && String(s.period || '').trim().toLowerCase() !== 'consultas')
        .filter(s => mesmoHospital(s.hospital))
        .forEach(s => itens.push(itemDoPlantao(context, s)));
    }
    if (querProcedimento) {
      procedimentos
        .filter(p => mesmoHospital(p.hospital_name))
        .forEach(p => itens.push(itemDoProcedimento(p)));
    }
    if (querDeposito) {
      depositos
        .filter(d => mesmoHospital(d.hospital_name))
        .forEach(d => itens.push(itemDoDeposito(d)));
    }
    itens.sort((a, b) => (b.data || b.competencia).localeCompare(a.data || a.competencia) || a.descricao.localeCompare(b.descricao, 'pt'));

    const resumo = {
      registros: itens.length,
      bruto: somar(itens, 'bruto'),
      semValor: itens.filter(i => i.bruto === null).length,
      semLiquido: itens.filter(i => i.liquido === null).length,
      tributos: somarDescontos(itens, 'tributo'),
      outros: somarDescontos(itens, 'outro'),
      naoIdentificados: somarDescontos(itens, 'nao_informado'),
      totalDescontado: somar(itens, 'totalDescontado'),
      liquido: somar(itens, 'liquido'),
      previsto: somar(itens.filter(i => i.situacao === 'previsto'), 'liquido'),
      recebido: somar(itens.filter(i => i.situacao === 'recebido'), 'liquido'),
      recebidoEfetivo: somar(itens.filter(i => i.valorRecebido !== null), 'valorRecebido'),
      comPendencia: itens.filter(i => i.faltando.length > 0).length,
    };

    const fixos = context.discounts
      .filter(d => d.tipo_desconto === 'valor_fixo')
      .map(d => ({
        descricao: String(d.descricao || '').trim(),
        valor: money(d.valor_desconto),
        fontePagadora: context.hospitals.find(h => h.id === d.hospital_id)?.name || '',
        doctor: context.doctors.find(m => m.id === d.doctor_id)?.full_name || '',
      }))
      .filter(d => mesmoHospital(d.fontePagadora));

    const meses = Array.from(new Set([
      ...datasPlantao.items.map(mesDoRegisto),
      ...datasProcedimento.items.map(mesDoRegisto),
      ...competencias.items.map(c => String(c || '')),
      competencia,
    ].filter(m => /^[0-9]{4}-[0-9]{2}$/.test(m)))).sort().reverse();

    const fontes = Array.from(new Set([
      ...itens.map(i => i.fontePagadora),
      ...fixos.map(f => f.fontePagadora),
      ...context.hospitals.map(h => h.name),
    ].filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt'));

    return Response.json({
      periodo: { inicio, fim, competencia, rotulo: `${mm}/${year}` },
      itens,
      resumo,
      fixos,
      meses,
      fontes,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}