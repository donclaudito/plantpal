import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

const PERGUNTAS = [
  'Quais descontos foram aplicados este mês?',
  'Quanto foi retido de Imposto de Renda?',
  'Qual foi o total bruto e líquido dos meus plantões?',
  'Quais descontos incidiram sobre este procedimento?',
];

export default function PerguntasDescontos() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-black text-slate-800">
        <Sparkles className="h-4 w-4 text-blue-600" />
        Perguntas rápidas
      </p>
      <p className="mt-1 text-xs text-slate-500">Abrem o assistente com a pergunta já enviada.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {PERGUNTAS.map((pergunta) => (
          <Link
            key={pergunta}
            to={`/Assistente?pergunta=${encodeURIComponent(pergunta)}`}
            className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:hover:bg-blue-500/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {pergunta}
          </Link>
        ))}
      </div>
    </div>
  );
}