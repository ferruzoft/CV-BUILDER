# Configurações, cópias e mudança

Seu currículo fica neste computador, em arquivos legíveis, com cópias automáticas.

![Idioma da interface (1), o projeto inteiro em zip (2) e as cópias de segurança (3)](../images/pt/settings.webp)

1. **Idioma da interface** e **Aparência** mudam só o aplicativo; o currículo mantém as cores do tema.
2. **Projeto completo (zip)**: seus dados em todos os idiomas, seus temas, fontes e ícones em um só arquivo.
   **Exportar projeto (.zip)…** para levar a outro computador ou guardar uma cópia em outro lugar; **Importar
   projeto (.zip)…** substitui o projeto atual (antes é feita uma cópia).
3. **Cópias de segurança**: uma cópia por dia de uso (as últimas 20) e antes de importar ou restaurar. **Fazer cópia
   agora** cria uma; **Restaurar** recupera uma. Importar e restaurar perguntam antes.

## Se um arquivo for recusado

![O que corrigir: o lugar no arquivo (1), a linha (2) e a lista para copiar (3)](../images/pt/import-problems.webp)

Quando um arquivo JSON não pode ser importado, o aplicativo diz o que corrigir, e seu currículo fica como estava:

1. A linha e a coluna, e o lugar no currículo, com o nome do item.
2. O que está errado, o que vai ali, e essa linha do arquivo.
3. **Copiar detalhes** copia a lista, para corrigir o arquivo em um editor de texto ou enviá-la a quem o fez. Ela
   contém partes do seu arquivo.

Corrija, salve o arquivo e importe de novo. Uma vírgula ou aspas fora do lugar escondem o resto, então esses erros
aparecem um de cada vez. Se o arquivo for grande demais, o aplicativo diz qual parte ocupa mais.

## Se algo não foi importado

![O aviso depois de importar (1) e o que o arquivo tinha e não está no seu currículo (2)](../images/pt/left-out.webp)

Um arquivo pode ser importado e mesmo assim ter algo que o aplicativo não usou: um nome escrito errado (`experiencia` em
vez de `experience`), uma parte escrita duas vezes, uma data que ele não consegue ler. O aviso lista tudo, com a linha e,
se houver um nome parecido, esse nome. Corrija o arquivo e importe de novo, ou adicione o que falta no editor.

Suas próprias anotações não aparecem na lista: qualquer nome que comece com `$`, `_` ou `//`.

## Onde seus dados ficam

**Abrir pasta de dados** mostra a pasta. No Windows é `%APPDATA%\CV Builder\data\`, no macOS
`~/Library/Application Support/CV Builder/data/` e no Linux `~/.config/CV Builder/data/`. Atualizar ou desinstalar
o aplicativo não mexe nela.

> As cópias de segurança ficam neste computador: guarde também o zip do projeto em outro lugar.
