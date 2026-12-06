import React, { useMemo } from 'react';
import { sanitizeHtml } from '@/lib/sanitizeHtml';

const ESTILOS =
  'text-sm leading-relaxed [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_b]:font-bold ' +
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2 [&_li]:mb-0.5 ' +
  '[&_h1]:text-base [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:font-bold [&_h4]:font-bold ' +
  '[&_table]:w-full [&_table]:text-xs [&_table]:border-collapse [&_table]:my-2 ' +
  '[&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-bold ' +
  '[&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1 ' +
  '[&_a]:text-blue-600 [&_a]:underline [&_hr]:my-2 [&_hr]:border-slate-200 [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:rounded';

export default function HtmlSeguro({ html, className = '' }) {
  const conteudo = useMemo(() => sanitizeHtml(html), [html]);
  return (
    <div
      className={`${ESTILOS} ${className}`}
      dangerouslySetInnerHTML={{ __html: conteudo }}
    />
  );
}