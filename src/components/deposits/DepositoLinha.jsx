import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STATUS_CONCILIACAO, dataLegivel, datasDosPagamentos } from '@/lib/conciliacaoPix';
import BotaoComprovante from './BotaoComprovante';
import { formatQuantity } from '@/lib/quantity';

const moeda = (valor) => `R$ ${(Number(valor) || 0).toFixed(2)}`;

const COR_DIFERENCA = {
  a_receber: 'text-slate-500',
  conforme: 'text-green-700',
  a_mais: 'text-purple-700',
  a_menos: 'text-amber-700',
};

export default function DepositoLinha({ deposito, conciliacao, formatMonth, onHolerite, onPixUpload, uploading }) {
  const [aberto, setAberto] = useState(false);
  const status = STATUS_CONCILIACAO[conciliacao.status];
  const diferenca = conciliacao.diferencaTexto;
  const comprovantes = conciliacao.pagamentos.filter((pagamento) => pagamento.comprovante_url);

  return (
    <>
      <tr
        onClick={() => setAberto(!aberto)}
        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-700"
      >
        <td className="px-6 py-4 text-sm font-bold text-slate-900">
          <button
            type="button"
            onClick={(evento) => {
              evento.stopPropagation();
              setAberto(!aberto);
            }}
            aria-expanded={aberto}
            className="flex items-center gap-1 text-left font-bold text-slate-900"
          >
            {aberto ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {deposito.doctorName || deposito.doctor_name}
          </button>
        </td>
        <td className="px-6 py-4 text-sm text-slate-600">{deposito.hospitalName || deposito.hospital_name}</td>
        <td className="px-6 py-4 text-sm text-slate-600">{formatMonth(deposito.mesCompetencia || deposito.mes_competencia)}</td>
        <td className="px-6 py-4 text-sm text-slate-600">
          {formatMonth(deposito.mesDeposito || deposito.mes_deposito)}
          {conciliacao.pagamentos.length > 0 && (
            <p className="mt-1 text-[11px] font-bold text-slate-500">
              Data do Pix: {datasDosPagamentos(conciliacao.pagamentos) || 'não identificada'}
            </p>
          )}
        </td>
        <td className="px-6 py-4 text-sm text-right font-bold text-slate-900">{formatQuantity(deposito.numPlantoes || deposito.num_plantoes)}</td>
        <td className="px-6 py-4 text-sm text-right font-bold text-slate-900">{moeda(conciliacao.previsto)}</td>
        <td className="px-6 py-4 text-sm text-right font-bold text-blue-600">{moeda(conciliacao.recebido)}</td>
        <td className="px-6 py-4 text-right">
          <span className={`text-xs font-black ${COR_DIFERENCA[diferenca.tipo]}`}>
            {diferenca.rotulo}
            {diferenca.valor > 0 && ` · ${moeda(diferenca.valor)}`}
          </span>
          {conciliacao.status === 'parcial' && (
            <p className="mt-1 text-[11px] text-slate-500">Saldo a receber: {moeda(conciliacao.saldoRestante)}</p>
          )}
        </td>
        <td className="px-6 py-4 text-center">
          <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${status.classe}`}>
            {status.rotulo}
          </span>
        </td>
        <td className="px-6 py-4 text-center" onClick={(evento) => evento.stopPropagation()}>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={() => onHolerite(deposito)} className="gap-2 bg-blue-600 hover:bg-blue-700">
              <FileText size={14} />
              Holerite
            </Button>
            <label>
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(evento) => {
                  const file = evento.target.files?.[0];
                  if (file) onPixUpload(deposito, file);
                  evento.target.value = '';
                }}
              />
              <Button size="sm" variant="outline" className="gap-2" disabled={uploading} asChild>
                <span>
                  <Upload size={14} />
                  {uploading ? 'Enviando...' : 'PIX'}
                </span>
              </Button>
            </label>
            {comprovantes.length > 0 && (
              <BotaoComprovante
                valor={comprovantes[comprovantes.length - 1].comprovante_url}
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Ver Comprovante
              </BotaoComprovante>
            )}
          </div>
        </td>
      </tr>

      {aberto && (
        <tr>
          <td colSpan={10} className="px-6 pb-4">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800">
              <div>
                <p className="text-xs font-black uppercase text-slate-500">
                  Competência {formatMonth(deposito.mesCompetencia || deposito.mes_competencia)} · depósito previsto{' '}
                  {formatMonth(deposito.mesDeposito || deposito.mes_deposito)}
                </p>
                {conciliacao.pagamentos.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    Data exata do depósito (Pix): {datasDosPagamentos(conciliacao.pagamentos) || 'não identificada'}
                  </p>
                )}
                <p className="mt-1">
                  Previsto líquido <strong className="text-slate-800">{moeda(conciliacao.previsto)}</strong> · recebido líquido{' '}
                  <strong className="text-slate-800">{moeda(conciliacao.recebido)}</strong>
                </p>
              </div>

              {conciliacao.pagamentos.length === 0 ? (
                <p>Nenhum Pix confirmado para este depósito. Valor previsto continua a receber.</p>
              ) : (
                <div>
                  <p className="text-xs font-black uppercase text-slate-500">Pix recebidos</p>
                  <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
                    {conciliacao.pagamentos.map((pagamento) => (
                      <li key={pagamento.id} className="flex flex-wrap items-baseline gap-2 py-2">
                        <span className="font-black text-slate-800">{moeda(pagamento.valor)}</span>
                        <span className="text-xs text-slate-500">Pix em {dataLegivel(pagamento.data_pagamento)}</span>
                        {pagamento.identificador && <span className="text-xs text-slate-500">· ID {pagamento.identificador}</span>}
                        {pagamento.legado && <span className="text-xs text-slate-500">· registro anterior</span>}
                        {pagamento.comprovante_url && (
                          <BotaoComprovante
                            valor={pagamento.comprovante_url}
                            className="ml-auto text-xs font-bold text-blue-600 underline"
                          >
                            Ver comprovante
                          </BotaoComprovante>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {conciliacao.saldoRestante > 0 && conciliacao.recebido > 0 && (
                <p className="text-xs font-bold text-amber-700">
                  Saldo restante a receber: {moeda(conciliacao.saldoRestante)}
                </p>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}