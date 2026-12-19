import React, { useState } from 'react';
import { FileSpreadsheet, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import ResultadoImportacaoSheets from '@/components/shifts/ResultadoImportacaoSheets';
import { formatMonthLabel } from '@/lib/dateKeys';

export default function ImportarPlantoesSheets({ isOpen, onClose, hospitals = [], mes, onImportado }) {
  const [hospital, setHospital] = useState('CSSM');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState(null);
  const [resultado, setResultado] = useState(null);

  if (!isOpen) return null;

  const handleImportar = async (todosOsMeses = false) => {
    setLoading(true);
    setErro(null);
    setResultado(null);
    try {
      const resposta = await base44.functions.invoke('importarPlantoesSheets', todosOsMeses
        ? { hospital, ano: Number(String(mes).slice(0, 4)), todosOsMeses: true }
        : { hospital, mes });
      if (resposta.data?.error) {
        setErro(resposta.data.error);
        return;
      }
      setResultado(resposta.data);
      try {
        await onImportado?.(resposta.data);
      } catch {
        setErro('A importação terminou, mas não foi possível recarregar a agenda. Clique em Importar agora para tentar atualizar novamente.');
      }
    } catch (e) {
      setErro(e?.response?.data?.error || e.message || 'Não foi possível importar os plantões.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-green-100 dark:bg-green-900/30">
              <FileSpreadsheet className="w-5 h-5 text-green-700 dark:text-green-400" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-wide text-sm">
                Importar plantões da planilha
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Lê a aba do mês selecionado no Google Sheets e atualiza os plantões dos profissionais escalados.
              </p>
              <p className="mt-2 text-sm font-semibold text-foreground">
                Mês a atualizar: {formatMonthLabel(mes)}
              </p>
            </div>
          </div>
          <button onClick={onClose} disabled={loading} aria-label="Fechar importação" className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
              Hospital dos plantões
            </label>
            <select
              value={hospital}
              disabled={loading}
              onChange={(e) => setHospital(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 dark:text-slate-200"
            >
              {hospitals.map((h) => (
                <option key={h.id} value={h.name}>{h.name}</option>
              ))}
            </select>
          </div>

          {erro && (
            <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl p-3 text-sm text-red-700 dark:text-red-300">
              {erro}
            </div>
          )}

          {resultado && !loading && !erro && (
            <ResultadoImportacaoSheets resultado={resultado} onAbrir={onClose} />
          )}

          {resultado?.semMedico?.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
              <p className="text-xs font-black uppercase tracking-wide text-amber-800 dark:text-amber-300 mb-1">
                Nomes sem médico cadastrado
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-400">
                {resultado.semMedico.join(', ')}
              </p>
            </div>
          )}

          {resultado?.naoReconhecidos?.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
              <p className="text-xs font-black uppercase tracking-wide text-amber-800 dark:text-amber-300 mb-1">
                Não reconhecido na planilha
              </p>
              <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-0.5">
                {resultado.naoReconhecidos.map((item, indice) => (
                  <li key={indice}>
                    {item.tipo === 'linha'
                      ? `Linha "${item.rotulo}"`
                      : `"${item.valor}" em ${item.data} (${item.rotulo})`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            onClick={() => handleImportar(false)}
            disabled={loading || !hospitals.length}
            className="w-full py-3 bg-green-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            {loading ? 'A importar…' : 'Importar agora'}
          </button>

          <button
            onClick={() => handleImportar(true)}
            disabled={loading || !hospitals.length}
            className="w-full py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
          >
            {loading ? 'A corrigir…' : `Corrigir todos os meses de ${String(mes).slice(0, 4)}`}
          </button>
        </div>
      </div>
    </div>
  );
}