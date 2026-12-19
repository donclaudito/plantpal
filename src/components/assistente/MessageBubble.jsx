import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Volume2, MoreVertical, Printer, Share2, Copy } from 'lucide-react';
import ToolCallDisplay from '@/components/assistente/ToolCallDisplay';
import HtmlSeguro from '@/components/assistente/HtmlSeguro';
import { contemHtml } from '@/lib/sanitizeHtml';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const ESTILOS_MARKDOWN =
  'text-sm leading-relaxed [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-bold [&_table]:w-full [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1';

export default function MessageBubble({ message, onOuvir, onImprimir, onCompartilhar }) {
  const ehUtilizador = message.role === 'user';
  const temAcoes = !ehUtilizador && Boolean(message.content);
  const podePartilhar =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className={`flex ${ehUtilizador ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-3 ${
          ehUtilizador
            ? 'bg-blue-600 text-white'
            : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
        }`}
      >
        {temAcoes && (
          <div className="mb-1 flex items-center justify-end gap-1">
            {onOuvir && (
              <button
                type="button"
                onClick={() => onOuvir(message.content)}
                className="flex items-center gap-1 rounded px-1 text-[11px] font-bold text-slate-400 transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                title="Ouvir esta resposta"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Ouvir
              </button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-slate-400 hover:text-slate-700"
                  aria-label="Ações da resposta"
                  title="Ações da resposta"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => onImprimir(message)}>
                  <Printer className="w-4 h-4" />
                  Imprimir resposta
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onCompartilhar(message)}>
                  {podePartilhar ? <Share2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {podePartilhar ? 'Compartilhar resposta' : 'Copiar resposta'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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