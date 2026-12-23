# Hábitos

Habit tracker e lista de tarefas para iPhone, instalado pelo Safari (Compartilhar → Adicionar à Tela de Início). Funciona offline.

Sem conta, os dados ficam só no aparelho. Com o login do Google, ficam também no Firestore, em um documento que só a própria conta lê. Nada é gravado neste repositório.

- `index.html`, `app.css`, `app.js`: telas e animações
- `logic.js`: streaks, tarefas e backup
- `report.js`: resumo semanal, mensal e anual em PDF ou imagem
- `cloud.js`: login com Google e sincronização, sem bibliotecas externas
- `config.js`: identificadores do projeto Firebase (vazio = sem login)
- `firestore.rules`: regras de acesso, para colar no console do Firebase
- `sw.js`: funcionamento offline
- `testes/`: rode com `node --test testes/logic.test.js`

Fonte: [Figtree](https://github.com/erikdkennedy/figtree), licença SIL OFL 1.1 (`figtree-LICENSE.txt`).
