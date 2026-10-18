/**
 * Bazana Design — Diagnóstico
 * Envio do formulário para o CRM.
 *
 * Antes este arquivo gravava direto na tabela `leads` do Supabase com a
 * anon key, sem passar por nenhuma validação ou proteção contra robôs.
 * Agora o envio passa por /crm/api/diagnostico (mesmo domínio, atrás do
 * rewrite em vercel.json), que confere origem, tamanho do corpo e o
 * campo-isca antes de gravar — igual ao /prebriefing.
 */

const DIAGNOSTICO_ENDPOINT = '/crm/api/diagnostico';

/**
 * Envia as respostas do diagnóstico para o CRM.
 *
 * @param {Object} answers - respostas coletadas do formulário (chave = name do campo)
 * @returns {Promise<{ok: boolean, error?: string}>}
 */
async function submitDiagnostico(answers) {
  const payload = {
    nome: answers.nome ?? null,
    email: answers.email ?? null,
    whatsapp: answers.whatsapp ?? null,
    empresa: answers.nome_escritorio ?? null,
    empresa_site: answers.empresa_site ?? '', // campo-isca: humano não preenche
    respostas: answers, // jsonb com todas as respostas, inclusive porte/área de atuação
  };

  try {
    const res = await fetch(DIAGNOSTICO_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('[diagnostico] Falha ao enviar:', res.status, text);
      return { ok: false, error: text };
    }

    return { ok: true };
  } catch (err) {
    console.error('[diagnostico] Erro de rede:', err);
    return { ok: false, error: String(err) };
  }
}
