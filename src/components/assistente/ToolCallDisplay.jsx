import React, { useState } from 'react';
import { ChevronDown, Loader2, Check, AlertTriangle } from 'lucide-react';

const parse = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const EM_ANDAMENTO = ['pending', 'running', 'in_progress'];

const estadoDoChamado = (toolCall) => {
  const results = parse(toolCall.results);
  const falhou =
    ['failed', 'error'].includes(toolCall.status) ||
    (typeof results === 'string' && /error|failed/i.test(results)) ||
    (results && results.success === false);
  if (falhou) return { texto: 'falhou', icone: AlertTriangle, cor: 'text-red-600' };
  if (EM_ANDAMENTO.includes(toolCall.status)) return { texto: 'a consultar...', icone: Loader2, cor: 'text-blue-600' };
  return { texto: 'concluído', icone: Check, cor: 'text-green-600' };
};

export default function ToolCallDisplay({ toolCall }) {
  const [aberto, setAberto] = useState(false);
  const { texto, icone: Icone, cor } = estadoDoChamado(toolCall);
  const projection = toolCall.display_projection || {};
  const emAndamento = EM_ANDAMENTO.includes(toolCall.status);
  const params = parse(toolCall.arguments_string);
  const results = parse(toolCall.results);

  if (projection.hide_details && projection.details_redacted) {
    return (
      <div className="mt-2 text-xs font-bold text-slate-500 flex items-center gap-1">
        <Icone size={12} className={`${cor} ${emAndamento ? 'animate-spin' : ''}`} />
        {emAndamento
          ? projection.active_label || projection.label
          : texto === 'falhou'
            ? projection.error_label || projection.label
            : projection.label}
      </div>
    );
  }

  return (
    <div className="mt-2 text-xs">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        className="flex items-center gap-1 font-bold text-slate-500 hover:text-slate-700"
      >
        <Icone size={12} className={`${cor} ${emAndamento ? 'animate-spin' : ''}`} />
        <span>{toolCall.name}</span>
        <span className="font-normal text-slate-400">• {texto}</span>
        <ChevronDown size={12} className={aberto ? 'rotate-180 transition-transform' : 'transition-transform'} />
      </button>
      {aberto && (
        <div className="mt-1 space-y-1">
          {params && (
            <pre className="bg-slate-50 border border-slate-200 rounded-lg p-2 overflow-x-auto text-[11px]">
              {typeof params === 'string' ? params : JSON.stringify(params, null, 2)}
            </pre>
          )}
          {results && (
            <pre className="bg-slate-50 border border-slate-200 rounded-lg p-2 overflow-x-auto text-[11px]">
              {typeof results === 'string' ? results : JSON.stringify(results, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}