import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import BotaoComprovante from './BotaoComprovante';
import PixReceiptReview from './PixReceiptReview';
import { chaveDeposito, conciliarDeposito, dataLegivel } from '@/lib/conciliacaoPix';
import { hospitalCandidates } from '@/lib/pixMatch';
import { analisarComprovante, classificarComprovante } from '@/lib/pixAutoSave';

const moeda = (valor) => `R$ ${(Number(valor) || 0).toFixed(2)}`;

const paraFormulario = (pagamento) => ({
  valor_pago: pagamento.valor ?? '',
  data_pagamento: pagamento.data_pagamento || '',
  doctor_id: pagamento.doctor_id || '',
  hospital_id: pagamento.hospital_id || '',
  mes_competencia: pagamento.mes_competencia || '',
  mes_deposito: pagamento.mes_deposito || '',
  identificador: pagamento.identificador || '',
  pagador: pagamento.pagador || '',
  recebedor: pagamento.recebedor || '',
  descricao: pagamento.descricao || '',
  tipo: pagamento.tipo || 'recebido',
  file_uri: pagamento.comprovante_url || '',
});

export default function ComprovantesARevisar({ pagamentos = [], doctors = [], hospitals = [], competencias = [], depositsData = [], formatMonth, onUpdate }) {
  const pendentes = pagamentos.filter((pagamento) => pagamento.status_revisao === 'a_revisar');
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  const abrir = (pagamento) => {
    setEditando(pagamento);
    setForm(paraFormulario(pagamento));
    setErro(null);
  };

  const fechar = () => {
    setEditando(null);
    setForm(null);
    setErro(null);
  };

  const analise = editando && form
    ? analisarComprovante({ dados: form, depositsData, pagamentos, ignorarId: editando.id })
    : null;
  const recebidoAnterior = analise?.matched ? conciliarDeposito(analise.matched, pagamentos).recebido : 0;
  const textoRecibo = form ? [form.pagador, form.recebedor, form.descricao].filter(Boolean).join(' ') : '';
  const sugestoes = hospitalCandidates(hospitals, textoRecibo).map((item) => item.hospital);

  const salvar = async () => {
    if (!(Number(form.valor_pago) > 0)) {
      setErro('Informe o valor do Pix.');
      return;
    }
    setSalvando(true);
    setErro(null);
    const classificacao = classificarComprovante({
      form,
      matched: analise.matched,
      duplicata: analise.duplicata,
      correspondencias: analise.correspondencias,
    });
    const doctor = doctors.find((item) => item.id === form.doctor_id);
    const hospital = hospitals.find((item) => item.id === form.hospital_id);
    const payload = {
      deposit_key: form.doctor_id && form.hospital_id && form.mes_competencia ? chaveDeposito(form) : '',
      deposit_id: analise.matched?.id || '',
      doctor_id: form.doctor_id || '',
      doctor_name: doctor?.full_name || '',
      hospital_id: form.hospital_id || '',
      hospital_name: hospital?.name || '',
      mes_competencia: form.mes_competencia || '',
      mes_deposito: form.mes_deposito || '',
      valor: Number(form.valor_pago) || 0,
      data_pagamento: form.data_pagamento || '',
      identificador: form.identificador || '',
      pagador: form.pagador || '',
      recebedor: form.recebedor || '',
      descricao: form.descricao || '',
      comprovante_url: form.file_uri || '',
      tipo: form.tipo === 'enviado' ? 'enviado' : 'recebido',
      ...classificacao,
    };
    if (!payload.data_pagamento) delete payload.data_pagamento;
    try {
      await onUpdate(editando.id, payload);
      fechar();
    } catch (err) {
      setErro(err?.message || 'Não foi possível salvar as correções.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900">Comprovantes a revisar</h2>
        <p className="text-sm text-slate-500">
          Comprovantes salvos sem conciliação automática: Pix enviado, possível duplicata, dados ilegíveis ou correspondência duvidosa. Eles não entram no total recebido enquanto não forem conciliados.
        </p>
      </div>

      {pendentes.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Nenhum comprovante aguardando revisão.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {pendentes.map((pagamento) => (
            <li key={pagamento.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="font-black text-slate-900">{moeda(pagamento.valor)}</span>
              <span className="text-sm text-slate-700">{pagamento.doctor_name || 'médico não identificado'}</span>
              <span className="text-xs text-slate-500">· {pagamento.hospital_name || 'hospital não identificado'}</span>
              <span className="text-xs text-slate-500">· competência {pagamento.mes_competencia ? formatMonth(pagamento.mes_competencia) : 'não identificada'}</span>
              <span className="text-xs text-slate-500">· Pix em {dataLegivel(pagamento.data_pagamento)}</span>
              <span className="flex items-center gap-1 text-xs font-bold text-amber-700">
                <AlertTriangle size={14} />
                {pagamento.motivo_revisao || 'A revisar'}
              </span>
              {pagamento.comprovante_url && (
                <BotaoComprovante valor={pagamento.comprovante_url} className="text-xs font-bold text-blue-600 underline">
                  Ver comprovante
                </BotaoComprovante>
              )}
              <Button size="sm" variant="outline" className="ml-auto" onClick={() => abrir(pagamento)}>
                Conferir
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={Boolean(editando)} onOpenChange={(aberto) => { if (!aberto) fechar(); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Conferir comprovante</DialogTitle>
            <DialogDescription>
              Corrija os dados e salve. O comprovante só é conciliado se houver uma única correspondência segura com o depósito previsto.
            </DialogDescription>
          </DialogHeader>
          {form && analise && (
            <div className="space-y-4">
              <PixReceiptReview
                form={form}
                onChange={(patch) => setForm((atual) => ({ ...atual, ...patch }))}
                doctors={doctors}
                hospitals={hospitals}
                competencias={competencias}
                matched={analise.matched}
                candidatos={analise.candidatos}
                sugestoes={sugestoes}
                textoRecibo={textoRecibo}
                formatMonth={formatMonth}
                recebidoAnterior={recebidoAnterior}
                duplicata={analise.duplicata}
              />
              {erro && <p className="text-sm text-red-600">{erro}</p>}
              <div className="flex gap-2 flex-wrap">
                <Button onClick={salvar} disabled={salvando} className="bg-green-600 hover:bg-green-700">
                  {salvando ? 'Salvando...' : 'Salvar correção'}
                </Button>
                <Button variant="outline" onClick={fechar} disabled={salvando}>Fechar</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}