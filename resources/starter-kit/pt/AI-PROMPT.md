# Prompt para converter seu currículo com um assistente de IA

1. Copie o texto entre as linhas abaixo no seu assistente de IA.
2. Anexe seu currículo atual (PDF ou Word) e o arquivo `cv-example.json` deste kit.
3. Salve a resposta como `meu-curriculo.json` e importe-a no CV Builder (**Importar arquivo JSON…**).
4. Leia com atenção o currículo importado: confira cada data, nome e número.

Privacidade: o aplicativo não envia nada, mas o assistente recebe o que você anexar. Tire antes o que você não
quiser compartilhar.

---

Anexo meu currículo e um arquivo chamado cv-example.json. Reescreva meu currículo como JSON com exatamente a
mesma estrutura de cv-example.json:

- Use as mesmas chaves e o mesmo aninhamento. Não adicione nem renomeie chaves. Mantenha "schemaVersion": 1.
- Escreva meus textos em português, como valores "pt"; defina "defaultLocale" como "pt" e "locales" como
  ["pt"]. Se meu currículo estiver em outro idioma, traduza-o com fidelidade.
- Use só informações que estejam no meu currículo. Nunca invente empregos, datas, números, habilidades nem
  certificações. Se faltar algo, omita o campo ou use uma lista vazia [].
- Datas como "AAAA" ou "AAAA-MM". Para o emprego atual, "end": null.
- Cada item de uma lista precisa de um "id": curto, único na sua lista, com letras minúsculas, números e
  hífens.
- Coloque as conquistas de cada emprego em "bullets", uma por item, começando com um verbo.
- Habilidades: dê "rating" de 0 a 5 em passos de 0.5 só se meu currículo mostrar um nível; senão, use 3.
- Certificações: "status" é "completed" ou "inProgress".
- Responda só com o JSON, completo e válido, sem comentários nem explicações.

---
