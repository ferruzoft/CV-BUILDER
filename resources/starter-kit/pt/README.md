# CV Builder — começar a partir de um arquivo JSON

Este kit traz três arquivos:

- `cv-example.json`: um currículo de exemplo completo (pessoa e empresas fictícias). Copie-o e troque os
  dados pelos seus.
- `README.md`: este guia, com o que significa cada campo e como importar o arquivo.
- `AI-PROMPT.md`: um prompt pronto para colar e converter, com um assistente de IA, o currículo que você já
  tem (PDF ou Word) para este formato.

## Importar o arquivo

Na tela de boas-vindas, escolha **Importar arquivo JSON…** (com um currículo já aberto: **Início → Começar
com outro currículo → Importar arquivo JSON…**). O aplicativo confere o arquivo antes de usá-lo e, se algo
estiver errado, diz o quê; antes é feita uma cópia do seu currículo atual. Depois de importar, tudo pode ser
editado no aplicativo.

## Textos em vários idiomas

Os textos que mudam com o idioma são escritos uma vez por idioma:

```json
"headline": { "pt": "Coordenadora de projetos", "en": "Project Coordinator" }
```

`locales` lista os idiomas do seu currículo e `defaultLocale` é o principal (usado quando falta uma
tradução). Nomes, e-mail, telefone, links, datas, avaliações, `id`, `issuer` e `stack` não são por idioma.

## Campo a campo

| Campo                 | O que é                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `schemaVersion`       | Sempre `1` neste formato.                                                                        |
| `person`              | `name`, `headline` (seu título), `location`, `phone`, `email`, `links` (`label` e `url`).        |
| `summary`             | Seu resumo profissional, um parágrafo curto.                                                     |
| `skills`              | `name`, `rating` de 0 a 5 em passos de 0.5 (4.5 = quatro estrelas e meia), `max` (5), `visible`. |
| `skillsExtra`         | Uma linha com outras habilidades, mostrada depois das avaliadas.                                 |
| `languages`           | `name`, `level` (por exemplo "Avançado (C1)") e uma `rating` opcional de 0 a 5.                  |
| `experience`          | Seus empregos: `company`, `role`, `location`, `start`, `end`, `bullets` (conquistas), `stack`.   |
| `earlierExperience`   | Empregos anteriores, numa seção mais curta. Mesmos campos de `experience`.                       |
| `education`           | `institution`, `degree`, `location`, `start`, `end`.                                             |
| `certifications`      | `title`, `shortTitle` opcional, `issuer`, uma `date` (ou `start`/`end`) e `status`.              |
| `achievements`        | Prêmios ou atividades: um `text` cada.                                                           |
| `metadata` (opcional) | O que é gravado dentro dos arquivos exportados: `title`, `subject`, `author`, `keywords`…        |

## Regras que evitam erros

- **Datas**: `"2024"` ou `"2024-03"` (ano e mês). Um `end` igual a `null` significa "até hoje".
- **`status`** de uma certificação: `"completed"` (concluída) ou `"inProgress"` (em andamento).
- **`id`**: um nome curto e único na sua lista (`"emprego-1"`, `"ingles"`); letras, números e hífens.
- Tire o que você não tiver: uma lista vazia `[]` funciona, e também omitir a seção.
- JSON é rigoroso: textos entre aspas duplas, vírgulas entre os itens, sem vírgula depois do último e sem
  comentários. Um editor de texto que marque os erros de JSON mostra a linha (veja _Sem IA_ abaixo) — melhor do
  que um validador on-line, que receberia o seu currículo.

## Sem IA

**O mais fácil — sem JSON.** No aplicativo, escolha **Começar com um currículo vazio** e digite seu currículo no
editor, seção por seção; o aplicativo cuida do formato.

**Ou preencha este exemplo à mão:**

1. Instale um editor gratuito que marque os erros de JSON enquanto você digita, como
   [Visual Studio Code](https://code.visualstudio.com) (Windows, macOS e Linux). O Bloco de Notas do Windows também funciona, mas não
   marca nada; evite processadores de texto e o TextEdit do macOS, que mudam as aspas e o formato do arquivo.
2. Faça uma cópia de `cv-example.json` (guarde o original para comparar) e abra a cópia no editor.
3. Percorra de cima para baixo trocando os valores que vêm depois de cada `:` e dentro de cada lista: textos
   entre aspas, números (`"rating": 4.5`), `true`/`false` e `null` (um emprego que terminou: troque `null` por uma
   data entre aspas, `"2024-03"`). Mantenha os nomes dos campos, as aspas dos textos, as vírgulas, os colchetes
   `[ ]` e as chaves `{ }` como estão.
4. Para tirar um item, apague o bloco `{ … }` inteiro e uma vírgula ao lado dele — a de depois, ou a de antes se
   for o último. Para adicionar um, copie um bloco junto com a vírgula (`{ … },`), cole logo antes de outro bloco e
   dê a ele um `id` novo.
5. Um idioma só? Coloque esse código em `locales` e `defaultLocale` (por exemplo `["pt"]` e `"pt"`), preencha esse
   idioma em cada texto e apague a linha do outro idioma (a segunda, por exemplo `"en": "…"`) e a vírgula no fim da
   linha de cima; senão, os textos do exemplo ficam no seu projeto.
6. Salve (o editor salva em UTF-8, que mantém os acentos) e importe com **Importar arquivo JSON…**.

Os cinco erros mais comuns:

- Falta uma vírgula entre dois campos ou dois itens.
- Uma vírgula depois do último item de uma lista ou do último campo de um bloco.
- Aspas duplas retas dentro de um texto: escreva `\"` ou use aspas tipográficas (“ ”).
- Uma data escrita de outro jeito: só `"2024"` ou `"2024-03"`, nunca `"03/2024"`.
- Um `status` de certificação que não é `"completed"` nem `"inProgress"`.

Se o aplicativo disser **O arquivo não é um JSON válido.** ou **O arquivo não tem o formato esperado.**, ele mostra o
que corrigir: a linha e a coluna, o lugar (`experience → item 1 → start` é a data de início do seu primeiro emprego)
e o que vai ali. Corrija, salve o arquivo e importe de novo; seu currículo no aplicativo fica como estava.

Se o arquivo for importado mas o aplicativo não usar algo dele (o nome de um campo escrito errado, um bloco colado duas
vezes), o aplicativo também lista isso. Você pode deixar anotações suas: dê a elas um nome que comece com `$` ou `_`, como
`"_nota"`.

## Usar um assistente de IA

Abra `AI-PROMPT.md`, copie o prompt no seu assistente, anexe seu currículo atual e este `cv-example.json`, e
salve a resposta como arquivo `.json`. Depois importe-o e **confira cada data e cada dado**: assistentes podem
errar. Se o aplicativo recusar o arquivo, **Copiar detalhes** copia o que corrigir, pronto para colar de volta no
assistente.

**Privacidade**: o CV Builder não envia nada para lugar nenhum. Usar um assistente on-line significa enviar
seu currículo para esse serviço; tire o que você não quiser compartilhar (por exemplo seu telefone ou
endereço) antes de anexá-lo.

## Outros arquivos que o aplicativo importa

Também funcionam um projeto exportado do CV Builder (JSON) e um arquivo [JSON Resume](https://jsonresume.org).
