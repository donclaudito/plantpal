import { chaveDeposito, possivelDuplicata } from '@/lib/conciliacaoPix';

// Reúne o que decide se um comprovante pode ser conciliado sozinho: a
// correspondência exata (médico + hospital + competência) e possíveis duplicatas.
export function analisarComprovante({ dados, depositsData = [], pagamentos = [], ignorarId = null }) {
  if (!dados) return { matched: null, candidatos: [], duplicata: null, correspondencias: 0 };

  const temChave = Boolean(dados.doctor_id && dados.hospital_id && dados.mes_competencia);
  const comMesmaChave = temChave
    ? depositsData.filter((deposito) => chaveDeposito(deposito) === chaveDeposito(dados))
    : [];

  const candidatos = dados.doctor_id && dados.mes_competencia
    ? depositsData.filter((deposito) =>
        (deposito.doctorId || deposito.doctor_id) === dados.doctor_id &&
        (deposito.mesCompetencia || deposito.mes_competencia) === dados.mes_competencia)
    : [];

  const duplicata = possivelDuplicata(
    (pagamentos || []).filter((pagamento) => pagamento.id !== ignorarId),
    {
      doctor_id: dados.doctor_id,
      hospital_id: dados.hospital_id,
      mes_competencia: dados.mes_competencia,
      valor: Number(dados.valor_pago) || 0,
      data_pagamento: dados.data_pagamento,
      identificador: dados.identificador,
    }
  );

  return {
    matched: comMesmaChave.length === 1 ? comMesmaChave[0] : null,
    candidatos,
    duplicata,
    correspondencias: comMesmaChave.length,
  };
}

// Só concilia automaticamente um Pix recebido com uma única correspondência
// segura. Qualquer dúvida mantém o comprovante em "A revisar", sem tocar no
// depósito previsto nem no valor previsto.
export function classificarComprovante({ form, matched, duplicata, correspondencias = 0 }) {
  const revisar = (motivo) => ({ status_revisao: 'a_revisar', motivo_revisao: motivo });

  if (form.tipo === 'enviado') return revisar('Pix enviado — não é receita');
  if (form.tipo !== 'recebido') return revisar('Tipo de Pix (recebido ou enviado) não confirmado');
  if (!(Number(form.valor_pago) > 0)) return revisar('Valor não identificado no comprovante');
  if (!form.data_pagamento) return revisar('Data do Pix não identificada');
  if (duplicata) return revisar('Possível duplicata de outro comprovante');
  if (!form.doctor_id) return revisar('Médico não identificado');
  if (!form.hospital_id) return revisar('Hospital não identificado');
  if (!form.mes_competencia) return revisar('Mês de competência não identificado');
  if (correspondencias > 1) return revisar('Mais de um depósito possível para estes dados');
  if (!matched) return revisar('Nenhum depósito previsto correspondente');

  return { status_revisao: 'conciliado', motivo_revisao: '' };
}