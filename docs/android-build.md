# Build Android da Flora

## Requisitos

- Node.js 20 ou superior e npm.
- JDK configurado para o Android Gradle Plugin usado pelo projeto.
- Android Studio e Android SDK instalados.
- Gradle Wrapper do projeto em `android/gradlew.bat`; nao e necessario instalar Gradle globalmente.

## Preparar o projeto

Na raiz do projeto:

```powershell
npm install
npm run build
npx cap sync android
```

O `cap sync` copia o build web para `android/app/src/main/assets/public` e atualiza os plugins nativos.

## Gerar APK de depuracao

```powershell
Set-Location android
.\gradlew.bat clean
.\gradlew.bat assembleMobileDebug
```

O arquivo resultante fica em:

```text
android\app\build\outputs\apk\mobile\debug\app-mobile-debug.apk
```

## Build para o totem Gertec SK-210 (leitor nativo Gertec)

O totem Gertec SK-210 deve usar o SDK nativo `GerSDK_v104.aar` como metodo principal de leitura. O modo *keyboard wedge* permanece apenas como fallback tecnico e a entrada manual continua disponivel.

```powershell
npm run build:totem
npx cap sync android
Set-Location android
.\gradlew.bat clean
.\gradlew.bat assembleTotemDebug
```

O modo é controlado pela variável `VITE_SCAN_MODE=gertec`, definida em `.env.totem` (carregado automaticamente pelo Vite quando o build roda com `--mode totem`). Para builds normais de celular, continue usando `npm run build` e `assembleMobileDebug`.

Sem `android/app/libs/GerSDK_v104.aar`, `assembleTotemDebug` falha de proposito com uma mensagem clara. Veja [docs/gertec-scanner-setup.md](gertec-scanner-setup.md).

Para a entrega local do MVP, ele pode ser copiado para:

```text
C:\Users\ulyss\Desktop\Flora\releases\Flora-MVP-1.0.0-debug.apk
```

APKs e AABs sao ignorados pelo Git e nao devem ser versionados.

## Instalar manualmente

Transfira o APK para o dispositivo, permita a instalacao da origem usada e abra o arquivo. O APK de debug e assinado automaticamente pela chave de debug do ambiente Android.

## Instalar com ADB

Com um dispositivo autorizado em `adb devices`:

```powershell
adb install -r "C:\Users\ulyss\Desktop\Flora\releases\Flora-MVP-1.0.0-debug.apk"
```

O parametro `-r` atualiza a instalacao existente sem apagar dados. Nao execute comandos de desinstalacao ou limpeza para atualizar o MVP.

## Atualizar uma versao existente

1. Altere `versionCode` para um inteiro maior em `android/app/build.gradle`.
2. Atualize `versionName` com a nova versao legivel.
3. Mantenha `package.json` e `capacitor.config.ts` coerentes quando a versao do produto mudar.
4. Execute build, sync e `assembleMobileDebug` ou `assembleTotemDebug` novamente.

O application ID atual e `br.com.pontogarden.flora`; ele deve permanecer estavel para que uma nova versao atualize o mesmo aplicativo.

## APK e AAB

- APK: pacote instalavel diretamente em dispositivo Android, adequado para testes internos.
- AAB: pacote para envio a Google Play, que gera APKs otimizados para cada aparelho.

O MVP gera apenas o APK de debug. Uma assinatura de producao, um keystore protegido e o fluxo `bundleRelease` devem ser preparados antes de qualquer publicacao.

## Erros comuns

- `JAVA_HOME` ausente: configure o JDK indicado pelo Android Studio e reabra o terminal.
- SDK nao encontrado: abra o projeto `android/` no Android Studio ou configure `android/local.properties` localmente. Esse arquivo nao entra no Git.
- Alteracoes web nao aparecem: execute `npm run build` e `npx cap sync android` antes do Gradle.
- Dispositivo `unauthorized`: desbloqueie o aparelho e aceite a chave RSA; nao instale enquanto o ADB nao indicar `device`.
- Falha por versao existente: aumente `versionCode` para a proxima distribuicao.

## Aparencia e orientacao

O aplicativo usa retrato no manifesto, preservando o comportamento do totem ja adotado pelo projeto. O layout web respeita areas seguras e usa `adjustResize` para que o teclado nao cubra os controles. Icones e splash sao derivados de `public/images/logo-flora.png` sem distorcer a marca-fonte.

## API de produção e tela do totem

O modo `totem` usa `https://flora-ponto-garden.onrender.com`, definido em `.env.totem`. O Vite valida o endereço, o modo Gertec e os identificadores essenciais do Firebase antes de gerar o build. Os identificadores públicos da configuração Web ficam em `.env.local`; nunca coloque credenciais administrativas ou segredos JRS no frontend. O backend Render aceita a origem Android `https://localhost`. A variante totem mantém a tela ligada enquanto a Activity estiver visível, sem alterar a variante mobile nem o timeout de acesso do cliente. A hospedagem gratuita pode suspender o servidor; teste também o primeiro acesso depois de inatividade e não trate o health check como prova de todas as integrações.
