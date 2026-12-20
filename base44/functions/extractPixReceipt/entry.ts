import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { file_uri, file_url } = await req.json().catch(() => ({}));

    // O comprovante fica em armazenamento privado: o link é assinado aqui, no servidor,
    // apenas para o usuário autenticado que enviou o arquivo.
    let alvo = typeof file_url === 'string' ? file_url : '';
    if (file_uri) {
      if (typeof file_uri !== 'string' || /^https?:\/\//i.test(file_uri)) {
        return Response.json({ error: 'file_uri inválido' }, { status: 400 });
      }
      const assinado = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri, expires_in: 600 });
      alvo = assinado.signed_url;
    }
    if (!alvo || !/^https:\/\//.test(alvo)) {
      return Response.json({ error: 'file_uri é obrigatório' }, { status: 400 });
    }

    const result = await base44.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({
      file_url: alvo,
      json_schema: {
        type: 'object',
        properties: {
          valor: { type: 'number', description: 'Valor total do PIX em reais, somente número, por exemplo 1500.00' },
          data: { type: 'string', description: 'Data efetiva do PIX no formato YYYY-MM-DD, exatamente como aparece no comprovante. Se a data não estiver legível, devolva string vazia: nunca estime ou deduza a data.' },
          pagador: { type: 'string', description: 'Nome de quem enviou o PIX' },
          recebedor: { type: 'string', description: 'Nome de quem recebeu o PIX' },
          descricao: { type: 'string', description: 'Descrição ou mensagem do comprovante' },
          tipo: { type: 'string', description: "Devolva 'recebido' quando o comprovante mostra o titular a receber o Pix (dinheiro entrou na conta dele) e 'enviado' quando o titular do comprovante enviou o Pix. Se não for possível concluir, devolva string vazia: nunca adivinhe." },
          identificador: { type: 'string', description: 'Identificador ou ID da transação PIX (end-to-end), quando aparecer no comprovante' },
        },
        required: ['valor'],
      },
    });

    if (result.status !== 'success') {
      return Response.json({ error: result.details || 'Não foi possível ler este recibo' }, { status: 422 });
    }

    const output = Array.isArray(result.output) ? result.output[0] : result.output;
    if (!output) return Response.json({ error: 'Nenhum dado encontrado no recibo' }, { status: 422 });

    return Response.json({ data: output });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}