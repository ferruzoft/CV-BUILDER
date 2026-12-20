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
  comentários. Se o aplicativo disser que o arquivo não é um JSON válido, cole-o em qualquer validador de JSON
  on-line para achar a linha.

## Usar um assistente de IA

Abra `AI-PROMPT.md`, copie o prompt no seu assistente, anexe seu currículo atual e este `cv-example.json`, e
salve a resposta como arquivo `.json`. Depois importe-o e **confira cada data e cada dado**: assistentes podem
errar.

**Privacidade**: o CV Builder não envia nada para lugar nenhum. Usar um assistente on-line significa enviar
seu currículo para esse serviço; tire o que você não quiser compartilhar (por exemplo seu telefone ou
endereço) antes de anexá-lo.

## Outros arquivos que o aplicativo importa

Também funcionam um projeto exportado do CV Builder (JSON) e um arquivo [JSON Resume](https://jsonresume.org).
