import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Volume2 } from 'lucide-react';
import ToolCallDisplay from '@/components/assistente/ToolCallDisplay';
import HtmlSeguro from '@/components/assistente/HtmlSeguro';
import { contemHtml } from '@/lib/sanitizeHtml';

const ESTILOS_MARKDOWN =
  'text-sm leading-relaxed [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-bold [&_table]:w-full [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1';

export default function MessageBubble({ message, onOuvir }) {
  const ehUtilizador = message.role === 'user';

  return (
    <div className={`flex ${ehUtilizador ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-3 ${
          ehUtilizador
            ? 'bg-blue-600 text-white'
            : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
        }`}
      >
        {!ehUtilizador && onOuvir && message.content && (
          <div className="flex justify-end mb-1">
            <button
              type="button"
              onClick={() => onOuvir(message.content)}
              className="flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-blue-600 transition-colors"
              title="Ouvir esta resposta"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Ouvir
            </button>
          </div>
        )}
        {message.content && (ehUtilizador ? (
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        ) : contemHtml(message.content) ? (
          <HtmlSeguro html={message.content} />
        ) : (
          <div className={ESTILOS_MARKDOWN}>
            <ReactMarkdown>{message.content}</ReactMarkdown>
          </div>
        ))}
        {message.tool_calls?.map((toolCall, indice) => (
          <ToolCallDisplay key={indice} toolCall={toolCall} />
        ))}
      </div>
    </div>
  );
}