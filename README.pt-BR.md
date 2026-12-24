# CV Builder

[English](README.md) · [Español (México)](README.es-MX.md) · **Português (Brasil)**

Aplicativo de desktop (Electron) que funciona sem internet para guardar um currículo como **dados
estruturados e em vários idiomas** e exportá-lo em diferentes layouts, formatos e idiomas, adaptado a cada
candidatura por meio de **variantes**.

Sem contas, sem servidores, sem telemetria: tudo fica no seu computador.

> Status: **MVP concluído**; há melhorias em andamento, veja o [backlog](docs/BACKLOG.md) (em inglês).

## O que ele faz

- **Um currículo, vários idiomas**: cada texto por idioma (es / pt / en para começar, você pode adicionar
  outros), com um painel de traduções pendentes.
- **Sua própria estrutura**: seções e campos são dados — crie, mude o tipo, reordene ou oculte direto no
  editor; mudar um tipo nunca perde valores; desfazer e refazer para tudo. Excluir ou exportar pergunta antes, e um
  aviso diz quando terminou (com Desfazer).
- **Pré-visualização ao vivo** do PDF real com zoom e lupa, também em uma janela própria (outra tela) que
  acompanha suas alterações e se ajusta à largura dela.
- **Variantes**: versões do currículo para cada tipo de candidatura (seções, itens, limites, outro resumo,
  idioma, tema, nome do arquivo), comparadas lado a lado.
- **Três layouts** (Navy Executive, Teal Sidebar, Minimal ATS) e um editor de temas; temas novos são pastas.
  Suas próprias fontes e seu próprio ícone de avaliação (um dente para um dentista…) no lugar de estrelas. Um
  tema compartilhado que carregue algo da internet, ou que use os truques habituais para esconder ou
  acrescentar texto, é recusado.
- **Exportações**: PDF com tags, Word nativo (fontes incorporadas, avaliações como imagens com texto
  alternativo), HTML autocontido, Markdown, texto simples para ATS, JSON e JSON Resume — um de cada vez ou em
  lote.
- **Metadados do arquivo** editados antes de exportar e **verificados depois**; revisão ATS, "o que o parser
  vê" e comparação local com uma vaga.
- **Preparo do currículo**: um número de 0 a 100 % no Início e no editor, com os próximos passos primeiro (quanto
  cada um soma e um botão que leva até lá) e um aviso curto em 50, 80 e 100 %. Os critérios e seus pesos estão no
  [manual](docs/manual/pt/02-editor.md).
- **Dados seguros**: JSON legível, cópias de segurança automáticas, o projeto inteiro em um zip. Os arquivos
  que você importa são verificados: um arquivo danificado, ou feito para causar dano, é recusado com o motivo
  (em um arquivo JSON, a linha a corrigir e como escrevê-la), e de um aceito se diz o que não foi importado. Os
  exportados não levam scripts, macros nem links perigosos.
- **Sua interface**: espanhol, português ou inglês (menus incluídos); aparência clara, escura ou a do sistema;
  uma tela Início e um tour guiado curto, que pode ser repetido em Ajuda → Tutorial.
- **Começo fácil**: um kit inicial (JSON de exemplo, guia e um prompt de IA para converter um currículo em PDF
  ou Word) e uma explicação "?" ao lado de cada termo técnico.

## Limitações e avisos

Leia isto antes de contar com o aplicativo para uma candidatura importante.

- **Testado só no Windows 10 (x64).** Cada mudança passa lá pelos testes unitários e da interface; o aplicativo
  empacotado é testado no fim de cada pacote de trabalho, e antes de cada versão se testa instalar, atualizar e
  desinstalar. O Windows 11 e o instalador arm64 não foram executados. **O macOS nunca foi compilado nem testado**: a configuração
  existe, mas ninguém executou o aplicativo em um Mac ainda — espere problemas e, por favor, informe-os. **O Linux é
  experimental**: os mesmos testes (menos a comparação com os designs aprovados) são executados no Ubuntu 24.04, e
  os pacotes são instalados e abertos em um Ubuntu e um Fedora limpos, mas tudo dentro do Docker; ninguém usou o
  aplicativo em um desktop Linux de verdade ainda.
- **Instaladores sem assinatura, sem atualizações automáticas.** O SmartScreen do Windows (e o Gatekeeper do
  macOS) mostram um aviso na primeira vez; versões novas são instaladas manualmente. São publicados os
  instaladores do Windows e os pacotes experimentais do Linux (em Releases); os do macOS são gerados localmente.
- **Os arquivos Word foram conferidos só no Microsoft Word 365 para Windows.** LibreOffice, Google Docs, Pages e
  versões antigas do Word não foram testados e podem diagramar o currículo de outro jeito (colunas laterais,
  espaçamento). O PDF é a referência.
- **A revisão ATS e o preparo do currículo são uma orientação, não uma garantia.** Eles verificam o que costuma
  confundir os sistemas de recrutamento; ninguém pode garantir como o sistema de uma empresa específica vai ler um
  currículo.
- **Acessibilidade**: o uso pelo teclado e os rótulos para leitores de tela seguem as práticas usuais, mas o
  aplicativo não foi testado com um leitor de tela real (NVDA, Narrador, VoiceOver).
- **Suas cópias são responsabilidade sua.** Tudo fica neste computador, inclusive as cópias de segurança (na
  mesma pasta). Guarde uma cópia em outro lugar com _Projeto completo (zip)_ em Configurações. Desinstalar o
  aplicativo não apaga seus dados.
- **O prompt de IA do kit inicial**: o aplicativo não envia nada para lugar nenhum, mas um assistente de IA
  online recebe tudo o que você colar ou anexar nele.
- **As fontes e os ícones que você adicionar** são usados sob as próprias licenças, que cabe a você respeitar;
  uma fonte precisa permitir incorporação em documentos. Ícones de avaliação devem ser SVG de uma só cor com
  formas preenchidas (contornos, texto e `use` não são desenhados).
- **Os textos prontos existem em espanhol, português e inglês** (títulos de seção, "atual", níveis de
  habilidade). Seu currículo pode estar em qualquer idioma, mas nos outros você mesmo digita esses textos; os
  nomes dos meses vêm dos dados regionais incluídos no aplicativo.

## Fontes, ícones e temas para importar

Onde encontrar material que o CV Builder consegue importar. Confira a licença de cada um antes de usar.

- **Fontes**: arquivos TrueType (`.ttf`) cuja licença permita incorporá-los em documentos e que tenham os acentos
  do espanhol e do português — por exemplo [Google Fonts](https://fonts.google.com) (baixe a família e use os arquivos da pasta
  `static`), [Font Squirrel](https://www.fontsquirrel.com) e [The League of Moveable Type](https://www.theleagueofmoveabletype.com), quase todas sob a SIL Open Font
  License.
- **Ícones de avaliação**: SVG de uma só cor com formas preenchidas — [Material Symbols](https://fonts.google.com/icons) (ative _Fill_;
  Apache 2.0), [Tabler Icons](https://tabler.io/icons) (o conjunto preenchido; MIT), [Phosphor Icons](https://phosphoricons.com) (o estilo _Fill_; MIT) e
  [Bootstrap Icons](https://icons.getbootstrap.com) (os ícones que terminam em `-fill`; MIT).
- **Temas**: um tema do CV Builder é um `.cvtheme.zip` feito com o aplicativo, então ainda não existe um catálogo
  externo: importe um que outra pessoa exportou, ou parta de um tema incluído e salve o seu
  ([Criar um tema](docs/CREATING_THEMES.md), em inglês).

## Requisitos do sistema

O aplicativo instalado não precisa de mais nada: ele traz o próprio ambiente de execução (não é preciso instalar
Node.js, Java nem .NET nem configurar variáveis de ambiente), funciona sem internet e, no Windows, é instalado para
o seu usuário sem permissões de administrador.

- **Windows** 10 ou 11, de 64 bits (x64 ou ARM64). Em um Windows anterior o instalador para com uma mensagem e um
  link para [atualizar o Windows](https://www.microsoft.com/software-download/windows11).
- **macOS** 13 Ventura ou posterior, Intel ou Apple silicon (ainda não testado). Um macOS anterior se recusa a
  abrir o aplicativo: [como atualizar o macOS](https://support.apple.com/en-us/108382).
- **Linux** de 64 bits (x64; os pacotes ARM64 são compilados em uma máquina ARM64): um Ubuntu, Debian ou Fedora com
  suporte vigente. O pacote declara as poucas bibliotecas do sistema que o aplicativo usa, e a instalação
  acrescenta a que faltar (isso precisa de internet).
- **Disco**: cerca de 400 MB para o aplicativo (a versão portátil precisa de uns 500 MB livres na pasta
  temporária a cada abertura) e cerca de 100 MB livres para o seu currículo, as cópias de segurança e as
  exportações. Ao iniciar, o aplicativo confere se consegue salvar na pasta de dados, se há espaço livre e se os
  próprios arquivos estão completos; se não, diz o que fazer, no seu idioma.
- **Para compilar a partir do código** (só desenvolvedores): Node.js 22.12 ou posterior e npm 10 ou posterior
  ([baixar o Node.js](https://nodejs.org/en/download); como instalar, em vídeo:
  [Windows, macOS e Linux, em inglês](https://www.youtube.com/watch?v=zgG1wG2APBY),
  [Windows 11, em espanhol](https://www.youtube.com/watch?v=9_coxUjgp5w)). `npm run dev` confere isso antes de iniciar e `npm ci` ao terminar de instalar; os dois dizem o que falta.

## Instalação

Baixe o arquivo do seu sistema em [Releases](../../releases/latest). Os instaladores do macOS não são publicados:
gere-os você mesmo, veja [Empacotamento](#empacotamento).

- **Windows**: `CV-Builder-<version>-setup-x64.exe` (ou `-arm64`) instala para o usuário atual; ou execute
  `CV-Builder-<version>-portable-x64.exe` sem instalar (ele se descompacta a cada vez: alguns segundos, com
  uma barra em movimento). Eles não têm assinatura: o SmartScreen pergunta uma vez (_Mais informações →
  Executar assim mesmo_). Para atualizar, execute o novo instalador: ele diz qual versão substitui, e seus
  currículos, temas, fontes e cópias de segurança são mantidos.
- **macOS** (ainda não testado, veja acima): abra o `.dmg` e arraste o aplicativo para Aplicativos. O macOS
  bloqueia aplicativos sem assinatura na primeira vez: permita em Ajustes do Sistema → Privacidade e Segurança →
  _Abrir Mesmo Assim_ (em versões anteriores, clique com o botão direito → _Abrir_).
- **Linux** (experimental, veja acima): na pasta do arquivo, `sudo apt install ./CV-Builder-<version>-amd64.deb` no
  Ubuntu e no Debian, ou `sudo dnf install ./CV-Builder-<version>-x86_64.rpm` no Fedora. Para atualizar, faça o mesmo com
  o novo arquivo; seus currículos, temas, fontes e cópias de segurança são mantidos.

Como usar: o **[manual do usuário](docs/manual/pt/README.md)**, com imagens — também dentro do aplicativo (Ajuda →
Manual do usuário, F1).

### Onde seus dados ficam

| Sistema | Pasta                                            |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\CV Builder\data\`                     |
| macOS   | `~/Library/Application Support/CV Builder/data/` |
| Linux   | `~/.config/CV Builder/data/`                     |

`cv.json` é o projeto (JSON legível); `backups/` guarda as cópias automáticas; seus próprios temas, fontes e
ícones de avaliação ficam ao lado da pasta de dados, em `CV Builder/themes/`, `fonts/` e `icons/`.
Configurações → _Abrir pasta de dados_ abre a pasta de dados. Desinstalar o aplicativo não apaga essas pastas.

## Documentação

| Documento                                                               | Para                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Manual do usuário](docs/manual/pt/README.md)                           | Usar o aplicativo, passo a passo e com imagens                           |
| [Criar um tema](docs/CREATING_THEMES.md)                                | Layouts novos sem código                                                 |
| [Estender o esquema](docs/EXTENDING_THE_SCHEMA.md)                      | Seções e campos novos (interface), tipos de campo novos, migrações       |
| [Empacotamento](docs/PACKAGING.md)                                      | Instaladores por sistema, assinatura, testes do aplicativo instalado     |
| [Compatibilidade](docs/COMPATIBILITY.md)                                | Versões fixadas e por quê                                                |
| [Segurança](SECURITY.md) · [Como é verificada](docs/security/README.md) | Relatar um problema em particular; auditorias e revisão de pull requests |
| [Backlog](docs/BACKLOG.md) · [Decisões (ADRs)](docs/adr)                | Melhorias planejadas e os motivos do design                              |

Esses documentos estão em inglês, exceto este README e o manual do usuário.

## Desenvolvimento

Requisitos: Node.js **≥ 22.12** (desenvolvido com 24.x) e npm 10+; Windows 10/11 (principal), macOS ou Linux.

```bash
npm ci
npm run dev          # app with hot reload
npm run verify       # the full local gate (there is no remote CI)
```

Seu currículo real fica fora do git: importe-o uma vez com _Importar arquivo JSON…_ e ele passa a morar na pasta
de dados do aplicativo. Os testes e exemplos usam `fixtures/cv-fixture.json` (dados fictícios).
`npm run check:privacy` (parte do `verify` e de um hook de pre-commit) compara cada arquivo versionado com seus
dados reais e falha se algum valor aparecer; `npm run check:privacy -- --history` faz o mesmo com todo o
histórico do git.

| Script                  | O que faz                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Executa o aplicativo em modo de desenvolvimento                                                                         |
| `npm run build`         | Build de produção em `out/`                                                                                             |
| `npm start`             | Executa o build de produção                                                                                             |
| `npm run verify`        | **Verificação local completa**: privacidade, formatação, lint, tipos, testes unitários + cobertura, build, E2E + visual |
| `npm test`              | Testes unitários (Vitest) com cobertura                                                                                 |
| `npm run test:e2e`      | Testes E2E e visuais (Playwright + Electron) sobre `out/` (antes, `npm run build`)                                      |
| `npm run check:compat`  | Versões das ferramentas, suporte do Electron, `npm outdated`, `npm audit`, licenças do que é distribuído                |
| `npm run check:update`  | Windows: instala, atualiza e desinstala uma cópia de teste e confere que os dados ficam                                 |
| `npm run check:linux`   | Com Docker, em qualquer sistema: os testes no Ubuntu, e os pacotes em um Ubuntu e um Fedora limpos                      |
| `npm run security:scan` | Sinais de alerta no branch de outra pessoa, antes de executar algo dele                                                 |
| `npm run notices`       | Regenera `THIRD_PARTY_NOTICES.md` (o `verify` falha se estiver desatualizado)                                           |
| `npm run dist:win`      | Instaladores do Windows (NSIS x64 + arm64) e `.exe` portátil                                                            |
| `npm run dist:mac`      | `dmg` + `zip` do macOS, universal (no macOS)                                                                            |
| `npm run dist:linux`    | `.deb` e `.rpm` do Linux (no Linux ou WSL2)                                                                             |

Arquitetura:

- `src/core` — lógica pura e independente de plataforma (esquema, migrações, resolver, renderizadores, ATS,
  comparação com vagas), com testes unitários completos.
- `src/main` — processo principal do Electron: janelas, segurança, persistência, backups, exportação,
  impressão.
- `src/preload` — ponte mínima e tipada (`window.cvApi`); cada chamada é validada com Zod no processo
  principal.
- `src/renderer` — interface em React, traduzida para es / pt / en.

Base de segurança: [ADR 0005](docs/adr/0005-electron-security-baseline.md). Trabalhar no repositório com o
Claude Code: `CLAUDE.md`, as skills em `.claude/skills/` e as proteções em `.claude/settings.json`
([ADR 0011](docs/adr/0011-claude-code-skills-and-guards.md)).

## Empacotamento

| Script               | Gera                                                   | Compile a partir de                                                                                             |
| -------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `npm run dist:win`   | Instaladores NSIS (x64, arm64) + `.exe` portátil (x64) | Windows 10/11                                                                                                   |
| `npm run dist:mac`   | `dmg` + `zip`, universal                               | Só macOS                                                                                                        |
| `npm run dist:linux` | `.deb`, `.rpm`                                         | Linux ou WSL2 (`.rpm` precisa de `rpmbuild`); com Docker, qualquer sistema: `npm run check:linux -- --packages` |

O resultado fica em `release/<version>/` (ignorado pelo git). Detalhes, assinatura, notarização e como o
aplicativo instalado foi testado: [docs/PACKAGING.md](docs/PACKAGING.md).

## Verificar no macOS e no Linux (manual, sem CI)

O código não depende de nada exclusivo do Windows (caminhos, nomes de arquivo e atalhos são tratados por
sistema), mas só o Windows é verificado de ponta a ponta a cada mudança. Para o Linux, `npm run check:linux` executa
os testes unitários e da interface e experimenta os pacotes dentro do Docker, a partir de qualquer sistema. Em um
Mac, uma máquina Linux ou WSL2:

1. Instale o Node.js ≥ 22.12 e o git. No Linux/WSL2, também as bibliotecas de que o Electron precisa e uma tela
   virtual; por exemplo, no Ubuntu: `sudo apt install libnss3 libatk-bridge2.0-0 libgtk-3-0 libgbm1 libasound2t64 xvfb`
   (mais `binutils` para o `.deb` e `rpm` para o `.rpm`).
2. Clone o repositório e execute `npm ci`.
3. Execute `npm run verify` (em uma sessão Linux/WSL2 sem tela: `xvfb-run -a npm run verify`). O Ubuntu 24.04 e os
   posteriores restringem a caixa de proteção (_sandbox_) do Chromium: se o aplicativo não abrir lá, faça o que a
   mensagem indica com `chrome-sandbox`. As capturas de referência visuais são do Windows e são ignoradas em outros
   sistemas; `CV_BUILDER_VISUAL=1` cria e compara o conjunto próprio daquele sistema em `tests/visual/<platform>/`.
4. Gere os instaladores (`npm run dist:mac` / `npm run dist:linux`) e execute os testes E2E no aplicativo
   empacotado (veja docs/PACKAGING.md).

## Licença

[MIT](LICENSE) © 2026 CV Builder contributors. O aplicativo inclui software e fontes de terceiros com as próprias
licenças permissivas (MIT, Apache-2.0, SIL OFL…), listados com seus textos em
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) e em Configurações → Sobre.
