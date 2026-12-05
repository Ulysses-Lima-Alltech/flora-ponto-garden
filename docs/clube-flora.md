# Clube de descontos — cadastro inicial

A tela /clube envia POST /api/club/registrations ao backend. Não utiliza o serviço simulado de contas nem salva dados pessoais no navegador. O Firebase Admin grava em club_registrations, no projeto já configurado com FIREBASE_ENABLED=true, FIREBASE_PROJECT_ID e Application Default Credentials. O ID determinístico evita duplicação; novos registros ficam pending_verification. O endpoint não retorna dados pessoais e não permite consulta pública. O consentimento tem versão e data do servidor. Cadastros anteriores não são sobrescritos ou reativados.

## Teste
- Verificar o scanner destacado, os quatro atalhos e o avatar original em resoluções reais do totem.
- Cadastrar um número de teste autorizado; conferir documento no console Firestore; repetir e verificar que não foi criado outro documento.
- Testar erro sem consentimento, telefone inválido, backend offline e retorno automático à tela inicial.
- Excluir registros de teste.

## Antes de uso comercial
- Verificar regras Firestore: negar leitura e escrita direta por clientes da coleção club_registrations. O Admin usa IAM.
- Configurar HTTPS, limitação distribuída no gateway e credenciais do backend; não expor credenciais ao frontend.
- Aprovar aviso de privacidade, responsável e canal para exclusão/cancelamento, retenção e atendimento aos titulares.
- Implementar confirmação de titularidade do WhatsApp e fluxo de descadastro antes de disparos; nenhum envio automático foi implementado.
- Implementar painel administrativo autenticado com acesso restrito. Não transformar o cadastro em login por telefone sem autenticação.
