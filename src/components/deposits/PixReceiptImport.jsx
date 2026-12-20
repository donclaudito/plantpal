import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Upload, Loader2, X, CheckCircle, AlertTriangle } from 'lucide-react';
import PixReceiptReview from './PixReceiptReview';
import { bestMatchName, hospitalCandidates, monthFromDate, toIsoDate } from '@/lib/pixMatch';
import { chaveDeposito, conciliarDeposito, possivelDuplicata } from '@/lib/conciliacaoPix';

export default function PixReceiptImport({ doctors, hospitals, competencias, depositsData, pagamentos = [], onSave, formatMonth, onClose }) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const readReceipt = async (file) => {
    setStatus('extracting');
    setError(null);
    setForm(null);
    setConfirmNew(false);
    setConfirmDuplicate(false);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const response = await base44.functions.invoke('extractPixReceipt', { file_uri });
      const extracted = response.data?.data || {};
      const valor = Number(extracted.valor) || 0;
      // A data vem só do comprovante: quando não está legível fica vazia e é
      // conferida antes de salvar, sem deduzir a data de pagamento.
      const dataPagamento = toIsoDate(extracted.data);
      const haystack = [extracted.pagador, extracted.recebedor, extracted.descricao].filter(Boolean).join(' ');
      const doctor = bestMatchName(doctors, 'full_name', haystack);
      const sugestoes = hospitalCandidates(hospitals, haystack);
      const topo = sugestoes[0];
      const ambiguo = topo ? sugestoes.filter((item) => item.hits === topo.hits).length > 1 : false;
      const hospital = topo && !ambiguo ? topo.hospital : null;

      setForm({
        valor_pago: valor || '',
        data_pagamento: dataPagamento,
        doctor_id: doctor?.id || '',
        hospital_id: hospital?.id || '',
        mes_competencia: monthFromDate(dataPagamento),
        mes_deposito: monthFromDate(dataPagamento),
        identificador: extracted.identificador || '',
        pagador: extracted.pagador || '',
        recebedor: extracted.recebedor || '',
        descricao: extracted.descricao || '',
        file_uri,
      });
      if (!valor) setError('Valor não identificado no recibo. Informe manualmente para calcular a entrada.');
      setStatus('review');
    } catch (err) {
      setError(err?.response?.data?.error || 'Não foi possível ler este recibo. Tente outro arquivo.');
      setStatus('idle');
    }
  };

  const matched = form
    ? depositsData.find((deposit) =>
        (deposit.doctorId || deposit.doctor_id) === form.doctor_id &&
        (deposit.hospitalId || deposit.hospital_id) === form.hospital_id &&
        (deposit.mesCompetencia || deposit.mes_competencia) === form.mes_competencia)
    : null;

  const conciliacaoAtual = matched ? conciliarDeposito(matched, pagamentos) : null;
  const recebidoAnterior = conciliacaoAtual?.recebido || 0;

  const textoRecibo = form ? [form.pagador, form.recebedor, form.descricao].filter(Boolean).join(' ') : '';
  const sugestoesHospital = form ? hospitalCandidates(hospitals, textoRecibo).map((item) => item.hospital) : [];

  // Depósitos do mesmo médico e competência são apenas possibilidades: só o
  // hospital confirma a correspondência, por isso nenhum é vinculado sozinho.
  const candidatos = form && !matched && form.doctor_id && form.mes_competencia
    ? depositsData.filter((deposit) =>
        (deposit.doctorId || deposit.doctor_id) === form.doctor_id &&
        (deposit.mesCompetencia || deposit.mes_competencia) === form.mes_competencia)
    : [];

  const duplicata = form
    ? possivelDuplicata(pagamentos, {
        doctor_id: form.doctor_id,
        hospital_id: form.hospital_id,
        mes_competencia: form.mes_competencia,
        valor: Number(form.valor_pago) || 0,
        data_pagamento: form.data_pagamento,
        identificador: form.identificador,
      })
    : null;

  const save = async () => {
    if (!form) return;
    if (!(Number(form.valor_pago) > 0)) {
      setError('Informe o valor recebido no recibo.');
      return;
    }
    if (!form.doctor_id || !form.hospital_id || !form.mes_competencia) {
      setError('Selecione médico, hospital e mês de competência.');
      return;
    }
    if (!form.data_pagamento) {
      setError('A data do Pix não foi identificada no comprovante. Confira o recibo e informe a data antes de salvar.');
      return;
    }
    if (duplicata && !confirmDuplicate) {
      setError('Já existe um Pix com estes dados. Confirme abaixo se não for duplicado.');
      return;
    }
    if (!matched && !confirmNew) {
      setError('Confirme o registro deste Pix sem depósito previsto correspondente.');
      return;
    }

    setError(null);
    setStatus('saving');
    const doctor = doctors.find((item) => item.id === form.doctor_id);
    const hospital = hospitals.find((item) => item.id === form.hospital_id);
    const chave = chaveDeposito({
      doctor_id: form.doctor_id,
      hospital_id: form.hospital_id,
      mes_competencia: form.mes_competencia,
    });

    const payload = {
      deposit_key: chave,
      deposit_id: matched?.id || '',
      doctor_id: form.doctor_id,
      doctor_name: doctor?.full_name || '',
      hospital_id: form.hospital_id,
      hospital_name: hospital?.name || '',
      mes_competencia: form.mes_competencia,
      mes_deposito: form.mes_deposito || matched?.mesDeposito || matched?.mes_deposito || '',
      valor: Number(form.valor_pago),
      data_pagamento: form.data_pagamento,
      identificador: form.identificador || '',
      pagador: form.pagador || '',
      recebedor: form.recebedor || '',
      descricao: form.descricao || '',
      comprovante_url: form.file_uri,
      origem: 'importacao',
    };

    try {
      await onSave(payload);
      setStatus('saved');
    } catch (err) {
      setError(err?.message || 'Não foi possível registrar este Pix.');
      setStatus('review');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 space-y-4">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-900">Importar recibo PIX</h2>
          <p className="text-sm text-slate-500">
            Envie um comprovante por vez; os dados são extraídos e você confere antes de registrar o recebimento. O arquivo fica em armazenamento privado e só abre por link temporário.
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
          <X size={18} />
        </Button>
      </div>

      {status === 'idle' && (
        <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-8 cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 transition-colors">
          <input
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) readReceipt(file);
              e.target.value = '';
            }}
          />
          <Upload size={24} className="text-slate-400" />
          <span className="text-sm font-bold text-slate-700">Selecionar recibo (imagem ou PDF)</span>
        </label>
      )}

      {status === 'extracting' && (
        <div className="flex items-center gap-3 text-slate-600 py-6">
          <Loader2 size={20} className="animate-spin" />
          <span className="text-sm font-bold">Extraindo dados do recibo...</span>
        </div>
      )}

      {(status === 'review' || status === 'saving') && form && (
        <>
          <PixReceiptReview
            form={form}
            onChange={update}
            doctors={doctors}
            hospitals={hospitals}
            competencias={competencias}
            matched={matched}
            candidatos={candidatos}
            sugestoes={sugestoesHospital}
            textoRecibo={textoRecibo}
            formatMonth={formatMonth}
            recebidoAnterior={recebidoAnterior}
            duplicata={duplicata}
          />

          {duplicata && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={confirmDuplicate} onChange={(e) => setConfirmDuplicate(e.target.checked)} />
              Confirmo que este Pix é um recebimento diferente e não uma duplicata
            </label>
          )}

          {!matched && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={confirmNew} onChange={(e) => setConfirmNew(e.target.checked)} />
              Confirmo registrar este Pix sem depósito previsto correspondente
            </label>
          )}

          <div className="flex gap-2 flex-wrap">
            <Button onClick={save} disabled={status === 'saving'} className="bg-green-600 hover:bg-green-700">
              {status === 'saving' ? 'Salvando...' : 'Confirmar recebimento'}
            </Button>
            <Button variant="outline" onClick={() => { setStatus('idle'); setForm(null); setError(null); }}>
              Enviar outro recibo
            </Button>
          </div>
        </>
      )}

      {status === 'saved' && (
        <div className="flex items-center gap-3 rounded-xl bg-green-50 border border-green-200 p-4">
          <CheckCircle size={18} className="text-green-600" />
          <span className="text-sm font-bold text-green-800">Recebimento registrado com o comprovante anexado.</span>
          <Button size="sm" variant="outline" onClick={() => { setStatus('idle'); setForm(null); setError(null); }}>
            Importar outro
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600 flex items-center gap-2">
          <AlertTriangle size={16} />
          {error}
        </p>
      )}
    </div>
  );
}