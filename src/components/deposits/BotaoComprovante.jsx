import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';

const LINK_PUBLICO_ANTIGO = /^https?:\/\//i;

// Comprovantes ficam em armazenamento privado: o arquivo só é aberto por um
// link temporário gerado para o usuário autenticado, nunca por URL permanente.
export default function BotaoComprovante({ valor, className = '', children = 'Ver comprovante' }) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(null);

  const abrir = async () => {
    setCarregando(true);
    setErro(null);
    try {
      if (LINK_PUBLICO_ANTIGO.test(String(valor || ''))) {
        setErro('Comprovante antigo em link público: precisa ser migrado antes de abrir.');
        return;
      }
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: valor, expires_in: 300 });
      window.open(signed_url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setErro('Não foi possível abrir o comprovante.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <>
      <button type="button" onClick={abrir} disabled={carregando} className={className}>
        {carregando ? 'Abrindo...' : children}
      </button>
      {erro && <p className="text-[11px] font-bold text-red-600">{erro}</p>}
    </>
  );
}