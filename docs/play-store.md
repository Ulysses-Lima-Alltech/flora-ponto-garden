# Publicar o Flora Mobile na Google Play

Somente o flavor **mobile** vai para a Play. O pacote publicado é
`br.com.pontogarden.flora.mobile` (o `applicationIdSuffix ".mobile"` do Gradle).
Ele não pode ser trocado depois do primeiro envio. O totem Gertec continua
sendo instalado manualmente e nunca vai para a Play.

Legenda: **[você]** exige suas mãos (conta, documento, pagamento, senha);
**[pronto]** já está resolvido no código.

## 1. Conta de desenvolvedor [você]

Acesse https://play.google.com/console/signup com a conta Google que vai ser
dona do app (de preferência um e-mail da empresa, não pessoal).

| | Organização (recomendado) | Pessoal |
|---|---|---|
| Para quem | Empresa (Ponto Garden) | Pessoa física |
| Exige | Número **D-U-N-S** da empresa, site, e-mail e telefone da empresa | Documento com foto |
| Teste fechado obrigatório | **Não** | **Sim**: 12 testadores por 14 dias seguidos antes de pedir produção (contas criadas após 13/11/2023) |
| Nome na loja | Nome da empresa | Seu nome ou nome escolhido, verificado |

- Taxa única de **US$ 25** (cartão internacional).
- O D-U-N-S é gratuito, pedido na Dun & Bradstreet (no Brasil via D&B/Cortera);
  costuma levar de alguns dias a algumas semanas. Se a empresa já tiver, use.
- A Play verifica identidade (documento), e-mail e telefone de contato, e pede
  para confirmar um aparelho Android pelo app Play Console.
- Desde 2026 o Google exige verificação do desenvolvedor para distribuir apps;
  a conta Play já cobre isso.

## 2. Chave de upload [você]

Gere a chave **fora** do repositório (exemplo: `C:\Users\<você>\Desktop\Flora\flora-upload.jks`).
O `keytool` vem com o Android Studio:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -keystore "$HOME\Desktop\Flora\flora-upload.jks" -alias flora-upload -keyalg RSA -keysize 2048 -validity 10000
```

Depois copie `android/keystore.properties.example` para `android/keystore.properties`
(ignorado pelo Git) e preencha as senhas. **Guarde o .jks e as senhas no gerenciador
de senhas e num backup.** Com a Assinatura de apps do Google Play, perder a chave de
upload tem conserto (pedido de redefinição ao Google), mas atrasa as atualizações.

## 3. Gerar o AAB [pronto + você]

```powershell
.\scripts\build-play-aab.ps1 -VersionCode 3 -VersionName 1.0.2
```

O script faz `build:mobile`, `cap sync` e `bundleMobileRelease`, e copia o arquivo
para `Flora-Mobile-<versão>-<code>.aab` na raiz. Cada envio precisa de um
`VersionCode` maior que o anterior. Sem `keystore.properties` o Gradle para com
uma mensagem clara em vez de gerar um bundle sem assinatura.

## 4. Criar o app no Play Console [você]

Criar app → nome **Flora - Ponto Garden**, idioma pt-BR, **App**, **Gratuito**.

## 5. Assinatura de apps do Google Play e login Google [você]

1. No primeiro envio (teste interno ou fechado), aceite a **Assinatura de apps do Google Play**.
2. Em *Testar e lançar > Configuração > Integridade do app > Assinatura de apps*, copie
   o **SHA-1 e o SHA-256 da chave de assinatura do app** e também os da **chave de upload**.
3. No Firebase (projeto `flora-ponto-garden`), app Android `br.com.pontogarden.flora.mobile`,
   adicione essas impressões digitais. Sem isso o **"Continuar com Google" falha** no app
   instalado pela Play, porque a Play reassina o app com a chave dela.

## 6. Política de privacidade e exclusão de conta [pronto + você]

- O app tem **Meu acesso > Excluir minha conta**: pede a senha (ou a conta Google de
  novo), apaga o perfil em `customers_v2` e o usuário do Firebase Auth
  (`DELETE /api/customers/me`, exige login de no máximo 10 minutos).
- **Publique o backend no Render** com essa versão antes de lançar o app.
- As páginas públicas estão em `legal/`. Troque os campos `{{...}}` (razão social, CNPJ,
  e-mail de privacidade, encarregado, endereço) e publique no Firebase Hosting:

```powershell
npx firebase-tools login
```

```powershell
npx firebase-tools deploy --only hosting --project flora-ponto-garden
```

  Endereços resultantes:
  - Política de privacidade: https://flora-ponto-garden.web.app
  - Exclusão de conta: https://flora-ponto-garden.web.app/excluir-conta

## 7. Conteúdo do app (Política do app) [você]

| Item | Resposta |
|---|---|
| Política de privacidade | https://flora-ponto-garden.web.app |
| Anúncios | Não contém anúncios |
| Acesso ao app | Algumas funções exigem login: informe um **e-mail e senha de teste** (conta já confirmada) para o revisor |
| Classificação de conteúdo | Questionário IARC: categoria "Referência, notícias ou educação"/"Compras"; responda não para violência, sexo, drogas, jogos de azar. Interação entre usuários: não. Resultado esperado: Livre |
| Público-alvo | 18 anos ou mais |
| ID de publicidade | Não usa |
| App governamental, financeiro, saúde, notícias | Não |

### Segurança dos dados

- Coleta dados? **Sim**. Compartilha com terceiros? **Não** (Firebase e Render são
  prestadores de serviço, não contam como compartilhamento).
- Criptografado em trânsito: **Sim**. O usuário pode pedir exclusão: **Sim**, URL
  https://flora-ponto-garden.web.app/excluir-conta
- Dados coletados (todos **opcionais**, só quem cria conta):

| Tipo | Finalidade |
|---|---|
| Informações pessoais > Nome | Funcionalidade do app, Gerenciamento da conta |
| Informações pessoais > Endereço de e-mail | Funcionalidade do app, Gerenciamento da conta, Comunicações do desenvolvedor |
| Informações pessoais > Número de telefone (WhatsApp) | Gerenciamento da conta, Publicidade ou marketing (só com autorização) |
| Informações pessoais > IDs do usuário (ID Firebase) | Gerenciamento da conta |

- **Fotos/vídeos: não declarar.** A câmera lê o código de barras no aparelho (ML Kit) e
  nada é enviado.
- Favoritos e histórico ficam só no aparelho, então não entram como coletados.

## 8. Ficha da loja [você]

| Item | Requisito |
|---|---|
| Nome | até 30 caracteres: `Flora - Ponto Garden` |
| Descrição curta | até 80 caracteres |
| Descrição completa | até 4000 caracteres |
| Ícone | PNG 512x512, até 1 MB |
| Gráfico de recursos | PNG/JPG 1024x500 |
| Capturas de tela | pelo menos 2 de celular (proporção até 2:1, lados entre 320 e 3840 px) |
| Categoria | Compras (ou Casa e decoração) |
| Contato | e-mail obrigatório; site e telefone opcionais |

Sugestão de descrição curta: *Plantas, cuidados e valores do Ponto Garden na palma da mão.*

## 9. Testes e lançamento [você]

1. **Teste interno** (até 100 pessoas, sem revisão demorada): envie o primeiro AAB e
   teste login e-mail, Google, câmera, valores e a exclusão de conta num celular real.
2. **Conta pessoal:** crie um **Teste fechado** com pelo menos **12 testadores** (lista de
   e-mails ou Grupo Google) que aceitem o convite e mantenham o app por **14 dias seguidos**.
   Depois peça acesso à produção no Painel e responda o questionário sobre o teste.
   **Conta de organização:** pode ir direto para produção.
3. **Produção:** país Brasil, envie a versão para revisão (normalmente horas a alguns dias;
   o primeiro app pode levar até uma semana).

## Checklist de lançamento

- [ ] Backend com `DELETE /api/customers/me` publicado no Render
- [ ] `legal/` preenchido e publicado no Firebase Hosting
- [ ] SHA-1/SHA-256 da Play e da chave de upload no Firebase
- [ ] Conta de teste para o revisor
- [ ] `versionCode` maior que o anterior a cada envio
