import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Upload, Loader2, X, CheckCircle, AlertTriangle } from 'lucide-react';
import PixReceiptReview from './PixReceiptReview';
import { bestMatchName, hospitalCandidates, monthFromDate, toIsoDate } from '@/lib/pixMatch';
import { chaveDeposito, conciliarDeposito } from '@/lib/conciliacaoPix';
import { analisarComprovante, classificarComprovante } from '@/lib/pixAutoSave';

export default function PixReceiptImport({ doctors, hospitals, competencias, depositsData, pagamentos = [], onSave, onUpdate, formatMonth, onClose }) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);
  const [salvo, setSalvo] = useState(null);
  const [resultado, setResultado] = useState(null);

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const analise = analisarComprovante({ dados: form, depositsData, pagamentos, ignorarId: salvo?.id });
  const recebidoAnterior = analise.matched ? conciliarDeposito(analise.matched, pagamentos).recebido : 0;
  const textoRecibo = form ? [form.pagador, form.recebedor, form.descricao].filter(Boolean).join(' ') : '';
  const sugestoesHospital = hospitalCandidates(hospitals, textoRecibo).map((item) => item.hospital);

  const montarPayload = (dados, matched, classificacao) => {
    const doctor = doctors.find((item) => item.id === dados.doctor_id);
    const hospital = hospitals.find((item) => item.id === dados.hospital_id);
    const payload = {
      deposit_key: dados.doctor_id && dados.hospital_id && dados.mes_competencia ? chaveDeposito(dados) : '',
      deposit_id: matched?.id || '',
      doctor_id: dados.doctor_id || '',
      doctor_name: doctor?.full_name || '',
      hospital_id: dados.hospital_id || '',
      hospital_name: hospital?.name || '',
      mes_competencia: dados.mes_competencia || '',
      mes_deposito: dados.mes_deposito || matched?.mesDeposito || matched?.mes_deposito || '',
      valor: Number(dados.valor_pago) || 0,
      data_pagamento: dados.data_pagamento || '',
      identificador: dados.identificador || '',
      pagador: dados.pagador || '',
      recebedor: dados.recebedor || '',
      descricao: dados.descricao || '',
      comprovante_url: dados.file_uri || '',
      tipo: dados.tipo === 'enviado' ? 'enviado' : 'recebido',
      origem: 'importacao',
      status_revisao: classificacao.status_revisao,
      motivo_revisao: classificacao.motivo_revisao,
    };
    // Data não identificada fica em branco: não é enviada para não gravar uma data inventada.
    if (!payload.data_pagamento) delete payload.data_pagamento;
    return payload;
  };

  // Salva o comprovante na hora: o arquivo vai para armazenamento privado e o
  // registro nasce conciliado ou como "A revisar", sem confirmação prévia.
  const readReceipt = async (file) => {
    setStatus('extracting');
    setError(null);
    setForm(null);
    setSalvo(null);
    setResultado(null);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const response = await base44.functions.invoke('extractPixReceipt', { file_uri });
      const extracted = response.data?.data || {};
      const valor = Number(extracted.valor) || 0;
      // A data vem só do comprovante: quando não está legível fica vazia.
      const dataPagamento = toIsoDate(extracted.data);
      const haystack = [extracted.pagador, extracted.recebedor, extracted.descricao].filter(Boolean).join(' ');
      const doctor = bestMatchName(doctors, 'full_name', haystack);
      const sugestoes = hospitalCandidates(hospitals, haystack);
      const topo = sugestoes[0];
      const ambiguo = topo ? sugestoes.filter((item) => item.hits === topo.hits).length > 1 : false;
      const hospital = topo && !ambiguo ? topo.hospital : null;
      const tipo = extracted.tipo === 'enviado' ? 'enviado' : extracted.tipo === 'recebido' ? 'recebido' : '';

      const dados = {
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
        tipo,
        file_uri,
      };
      setForm(dados);

      const { matched, duplicata, correspondencias } = analisarComprovante({
        dados,
        depositsData,
        pagamentos,
        ignorarId: null,
      });
      const classificacao = classificarComprovante({ form: dados, matched, duplicata, correspondencias });
      const registro = await onSave(montarPayload(dados, matched, classificacao));
      setSalvo(registro || null);
      setResultado(classificacao);
      setStatus('saved');
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Não foi possível ler este comprovante. Tente outro arquivo.');
      setStatus('idle');
    }
  };

  const salvarCorrecao = async () => {
    if (!form) return;
    if (!(Number(form.valor_pago) > 0)) {
      setError('Informe o valor do Pix.');
      return;
    }
    setError(null);
    setStatus('saving');
    const classificacao = classificarComprovante({
      form,
      matched: analise.matched,
      duplicata: analise.duplicata,
      correspondencias: analise.correspondencias,
    });
    const payload = montarPayload(form, analise.matched, classificacao);
    try {
      if (salvo?.id) await onUpdate(salvo.id, payload);
      else setSalvo(await onSave(payload));
      setResultado(classificacao);
      setSalvo((prev) => ({ ...(prev || {}), ...payload }));
      setStatus('saved');
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar as correções.');
      setStatus('review');
    }
  };

  const reiniciar = () => {
    setStatus('idle');
    setForm(null);
    setSalvo(null);
    setResultado(null);
    setError(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 space-y-4">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-900">Importar recibo PIX</h2>
          <p className="text-sm text-slate-500">
            Envie um comprovante por vez. Os dados legíveis são registrados automaticamente; se houver qualquer dúvida, o comprovante fica em “A revisar” e você confere depois. O arquivo fica em armazenamento privado e só abre por link temporário.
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
          <span className="text-sm font-bold">Extraindo dados e salvando o comprovante...</span>
        </div>
      )}

      {status === 'saved' && resultado && (
        <div className={`rounded-xl border p-4 space-y-2 ${resultado.status_revisao === 'conciliado' ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
          <p className={`flex items-center gap-2 text-sm font-bold ${resultado.status_revisao === 'conciliado' ? 'text-green-800' : 'text-amber-800'}`}>
            {resultado.status_revisao === 'conciliado' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
            {resultado.status_revisao === 'conciliado'
              ? 'Comprovante registrado e conciliado com o depósito previsto.'
              : `Comprovante salvo como “A revisar”: ${resultado.motivo_revisao}.`}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => setStatus('review')}>Conferir / corrigir</Button>
            <Button size="sm" variant="outline" onClick={reiniciar}>Importar outro</Button>
          </div>
        </div>
      )}

      {(status === 'review' || status === 'saving') && form && (
        <>
          <p className="text-xs font-bold text-slate-500">
            O comprovante já está salvo. As alterações atualizam este mesmo registro e não mudam o valor previsto do depósito.
          </p>

          <PixReceiptReview
            form={form}
            onChange={update}
            doctors={doctors}
            hospitals={hospitals}
            competencias={competencias}
            matched={analise.matched}
            candidatos={analise.candidatos}
            sugestoes={sugestoesHospital}
            textoRecibo={textoRecibo}
            formatMonth={formatMonth}
            recebidoAnterior={recebidoAnterior}
            duplicata={analise.duplicata}
          />

          <div className="flex gap-2 flex-wrap">
            <Button onClick={salvarCorrecao} disabled={status === 'saving'} className="bg-green-600 hover:bg-green-700">
              {status === 'saving' ? 'Salvando...' : 'Salvar correção'}
            </Button>
            <Button variant="outline" onClick={() => setStatus('saved')} disabled={status === 'saving'}>
              Voltar
            </Button>
            <Button variant="outline" onClick={reiniciar} disabled={status === 'saving'}>
              Importar outro
            </Button>
          </div>
        </>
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