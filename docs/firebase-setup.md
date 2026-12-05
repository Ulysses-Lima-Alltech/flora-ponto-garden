# Firebase Flora: autenticação e banco

Use o projeto existente flora-ponto-garden (Spark). Ative somente E-mail/senha em Authentication. Não ative Google nem SMS. Configure o app web existente em .env.local com os identificadores VITE_FIREBASE_* e VITE_FLORA_API_URL. O backend precisa de FIREBASE_ENABLED=true, FIREBASE_PROJECT_ID igual ao frontend, Application Default Credentials e CORS_ORIGINS com as origens reais do navegador/totem. Nunca versione credenciais administrativas. Em produção, use HTTPS.

## Firestore
Mantenha as regras deny-all já publicadas (firestore.rules). O frontend não lê/escreve diretamente no Firestore. O Admin SDK valida o ID token e usa o UID autenticado como ID em customers_v2. A leitura e a alteração de consentimento exigem e-mail confirmado. A criação do perfil é idempotente, não sobrescreve cadastros existentes e não recebe senha. Firebase Auth armazena e gerencia as credenciais. Cadastro e login usam memória somente; o totem encerra a sessão ao sair ou após 90 segundos totais sem interação. O aviso aparece aos 75 segundos e os 15 segundos de contagem fazem parte do limite.

Registros legados em customers e club_registrations não foram migrados ou excluídos. Nunca associe contas antigas automaticamente por telefone; validar identidade e consentimento antes de uma migração. O WhatsApp é um contato declarado, ainda não verificado. Não enviar campanhas para registros pendentes de verificação. Recuperação de senha e confirmação são enviadas pelo Firebase.

## Testes locais
- npm run build; npm run dev na raiz; npm run dev em backend.
- Cadastro com e sem autorização comercial. Confira Authentication e customers_v2 no console. Confirme o e-mail pelo celular; entre com senha correta e teste senha incorreta, redefinição e reenvio.
- Simule falha de gravação: após recuperar conexão, confirme o e-mail e use login para completar perfil inexistente (se necessário, reenvie confirmação na tela de login).
- Tente GET /api/customers/me sem token e com token inválido (401); token de e-mail não confirmado não lê perfil (403). Teste que duas contas não acessam dados uma da outra.
- Teste saída, aviso aos 75 segundos, encerramento aos 90 segundos totais, reinício da contagem ao continuar, recarga, retorno do aplicativo, troca de conta e ausência de dados pessoais em armazenamento local. Favoritos e histórico são somente da sessão; compras/dicas reais ainda não integradas.
- Simule 800x1280 e viewports CSS menores (por exemplo 600x960 e 480x768), depois teste no Gertec. Confira scanner, quatro atalhos, avatar, banner, navegação, teclado e scroll do formulário.
- Antes de produção: verifique credenciais/IAM, HTTPS, limites distribuídos, política de senhas e proteção contra enumeração, canal de direitos LGPD, retenção, verificação de WhatsApp e descadastro. Não há disparos automáticos.

A sessão autenticada é global (em memória) e permanece ativa ao navegar entre telas. Trocar de página ou ocultar temporariamente a WebView não encerra a sessão por si só; o prazo absoluto de 90 segundos continua correndo. O aviso aparece aos 75 segundos se a tela estiver visível; ao voltar de segundo plano, o prazo original é reavaliado. Recarregar ou sair efetivamente do documento limpa a identidade. Execute `npm run test:idle` para testar os limites e valide a navegação e a abertura do scanner no Gertec.
