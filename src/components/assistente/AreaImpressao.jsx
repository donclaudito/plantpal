import React from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import { contemHtml, sanitizeHtml } from '@/lib/sanitizeHtml';

const NOME_ASSISTENTE = 'Assistente de escalas';

const formatarData = (valor) => {
  if (!valor) return '';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

function Corpo({ mensagem }) {
  const conteudo = mensagem?.content || '';
  if (!conteudo) return null;
  if (mensagem.role === 'user') {
    return <p className="print-texto print-pre">{conteudo}</p>;
  }
  if (contemHtml(conteudo)) {
    return <div className="print-texto" dangerouslySetInnerHTML={{ __html: sanitizeHtml(conteudo) }} />;
  }
  return (
    <div className="print-texto">
      <ReactMarkdown>{conteudo}</ReactMarkdown>
    </div>
  );
}

function MensagemImpressa({ mensagem }) {
  const autor = mensagem.role === 'user' ? 'Você' : NOME_ASSISTENTE;
  const data = formatarData(mensagem.metadata?.created_date || mensagem.created_date);
  return (
    <section className="print-mensagem">
      <p className="print-autor">
        {autor}
        {data ? ` · ${data}` : ''}
      </p>
      <Corpo mensagem={mensagem} />
    </section>
  );
}

export default function AreaImpressao({ documento }) {
  if (!documento || typeof document === 'undefined') return null;

  const mensagens = (documento.tipo === 'conversa' ? documento.mensagens || [] : [documento.mensagem])
    .filter((mensagem) => mensagem && !mensagem.hidden && (mensagem.content || '').trim());

  const impressoEm = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return createPortal(
    <div className="print-root">
      <div className="print-folha">
        <header className="print-cabecalho">
          <p className="print-marca">Refua Catan · Assistente de escalas</p>
          <h1 className="print-titulo">
            {documento.tipo === 'conversa' ? documento.titulo || 'Conversa' : 'Resposta do assistente'}
          </h1>
          <p className="print-meta">Impresso em {impressoEm}</p>
        </header>

        {mensagens.length === 0 ? (
          <p className="print-texto">Nenhuma mensagem para imprimir.</p>
        ) : (
          mensagens.map((mensagem, indice) => (
            <MensagemImpressa key={indice} mensagem={mensagem} />
          ))
        )}

        <footer className="print-rodape">Documento gerado pelo Assistente de escalas · Refua Catan</footer>
      </div>
    </div>,
    document.body
  );
}