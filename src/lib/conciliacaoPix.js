const numero = (valor) => {
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
};

export const arredondar = (valor) => Math.round(numero(valor) * 100) / 100;

// Data exata do Pix, sempre mostrada separada do mês de competência.
export const dataLegivel = (iso) => {
  const partes = String(iso || '').slice(0, 10).split('-');
  if (partes.length !== 3 || partes[0].length !== 4) return 'data não identificada';
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
};

// Datas exatas dos recebimentos confirmados, para mostrar junto do mês de depósito.
export const datasDosPagamentos = (pagamentos) => {
  const unicas = [
    ...new Set((pagamentos || []).map((pagamento) => String(pagamento.data_pagamento || '').slice(0, 10)).filter(Boolean)),
  ];
  if (!unicas.length) return '';
  const legiveis = unicas.map(dataLegivel);
  if (legiveis.length <= 2) return legiveis.join(' e ');
  return `${legiveis.slice(0, 2).join(', ')} (+${legiveis.length - 2})`;
};

// Um depósito previsto e um Pix pertencem ao mesmo grupo quando têm o mesmo
// médico, o mesmo hospital confirmado e a mesma competência.
export const chaveDeposito = (item) => [
  item.doctor_id || item.doctorId || '',
  item.hospital_id || item.hospitalId || '',
  item.mes_competencia || item.mesCompetencia || '',
].join('|');

const pagamentoLegado = (deposito) => {
  const valor = numero(deposito.valor_pago);
  if (valor <= 0) return null;
  return {
    id: `legado-${deposito.id || chaveDeposito(deposito)}`,
    valor,
    data_pagamento: deposito.data_pagamento || '',
    identificador: '',
    comprovante_url: deposito.comprovante_pix || '',
    legado: true,
  };
};

// Comprovantes "A revisar" e Pix enviados nunca entram na conciliação.
export const contabilizaPagamento = (pagamento) =>
  pagamento?.tipo !== 'enviado' &&
  pagamento?.status_revisao !== 'a_revisar';

// Recebimentos confirmados do depósito, do mais antigo para o mais recente.
// Registros de depósito antigos, sem Pix detalhado, continuam a aparecer como
// um único recebimento já registrado.
export function pagamentosDoDeposito(pagamentos, deposito) {
  const chave = chaveDeposito(deposito);
  const encontrados = (pagamentos || [])
    .filter(contabilizaPagamento)
    .filter((pagamento) => chaveDeposito(pagamento) === chave)
    .sort((a, b) => String(a.data_pagamento || '').localeCompare(String(b.data_pagamento || '')));
  if (encontrados.length) return encontrados;
  const legado = pagamentoLegado(deposito);
  return legado ? [legado] : [];
}

export const STATUS_CONCILIACAO = {
  pendente: { rotulo: 'Pendente', classe: 'bg-blue-100 text-blue-700' },
  parcial: { rotulo: 'Parcial', classe: 'bg-amber-100 text-amber-700' },
  pago: { rotulo: 'Pago', classe: 'bg-green-100 text-green-700' },
  pago_diferenca: { rotulo: 'Pago com diferença', classe: 'bg-purple-100 text-purple-700' },
};

export function conciliarDeposito(deposito, pagamentos) {
  const previsto = arredondar(deposito.valorLiquido ?? deposito.valor_liquido);
  const lista = pagamentosDoDeposito(pagamentos, deposito);
  const recebido = arredondar(lista.reduce((total, pagamento) => total + numero(pagamento.valor), 0));
  const diferenca = arredondar(recebido - previsto);
  const saldoRestante = arredondar(Math.max(previsto - recebido, 0));

  let status = 'pendente';
  if (recebido > 0) {
    if (previsto > 0 && recebido < previsto) status = 'parcial';
    else if (diferenca === 0) status = 'pago';
    else status = 'pago_diferenca';
  }

  let diferencaTexto;
  if (recebido === 0) {
    diferencaTexto = { tipo: 'a_receber', rotulo: 'A receber', valor: previsto };
  } else if (diferenca === 0) {
    diferencaTexto = { tipo: 'conforme', rotulo: 'Pago conforme previsto', valor: 0 };
  } else if (diferenca > 0) {
    diferencaTexto = { tipo: 'a_mais', rotulo: 'Recebido a mais', valor: diferenca };
  } else {
    diferencaTexto = { tipo: 'a_menos', rotulo: 'Recebido a menos', valor: Math.abs(diferenca) };
  }

  return { previsto, recebido, diferenca, saldoRestante, status, diferencaTexto, pagamentos: lista };
}

export const normalizarIdentificador = (valor) => String(valor || '').replace(/\s+/g, '').toUpperCase();

// Avisa quando o mesmo Pix parece já estar registrado: pelo identificador da
// transação ou pela combinação de médico, hospital, competência, valor e data.
export function possivelDuplicata(pagamentos, candidato) {
  const identificador = normalizarIdentificador(candidato.identificador);
  return (pagamentos || []).find((pagamento) => {
    if (identificador && normalizarIdentificador(pagamento.identificador) === identificador) return true;
    return (
      chaveDeposito(pagamento) === chaveDeposito(candidato) &&
      arredondar(pagamento.valor) === arredondar(candidato.valor) &&
      String(pagamento.data_pagamento || '') === String(candidato.data_pagamento || '')
    );
  }) || null;
}

// Pix confirmados que não têm nenhum depósito previsto com a mesma chave.
export function pagamentosSemDeposito(pagamentos, depositos) {
  const chaves = new Set((depositos || []).map(chaveDeposito));
  return (pagamentos || [])
    .filter(contabilizaPagamento)
    .filter((pagamento) => !chaves.has(chaveDeposito(pagamento)));
}