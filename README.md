# KidSafe Chat

Versão com interface premium, chat moderno, menu refinado, avisos organizados e experiência responsiva para família e crianças.


Versao atualizada com as 10 melhorias solicitadas e correcao das notificacoes repetidas de pedidos de amizade.

## Principais mudancas

1. Central de notificacoes inteligente com tipos, status, leitura, resolucao e arquivamento.
2. Correcao de duplicidade em pedidos de amizade usando `notificationKey` e `requestKey` deterministico.
3. Botao **Algo me incomodou** dentro do chat e relato rapido em contatos.
4. Bloqueio preventivo antes do envio quando a mensagem contem telefone, e-mail, endereco ou link.
5. Historico de decisoes em `auditLogs` com antes/depois para aprovacoes, bloqueios, grupos e pausas.
6. Aba de contatos bloqueados com desbloquear/remover amizade.
7. Aba de grupos supervisionados com somente grupos aprovados, visualizacao de membros e pausa.
8. Modo somente leitura para pais/admin nas conversas.
9. Dashboard de risco no painel Saude da Crianca.
10. Exportacao mensal TXT com filhos, amigos, grupos, alertas, relatos e conquistas.

## Arquivos importantes

- `index.html`
- `assets/js/app.js`
- `assets/css/styles.css`
- `assets/images/avatars/avatar_1.svg` a `avatar_20.svg`
- `firestore.rules`
- `storage.rules`
- `firebase.json`

## Deploy

Publique Hosting e regras juntos:

```bash
firebase deploy --only hosting,firestore:rules,storage
```

## Observacao importante

As melhorias de notificacao e relatos dependem da publicacao de `firestore.rules`. Se o app for publicado sem as regras novas, criancas podem nao conseguir criar relatos e pais podem nao conseguir resolver alguns registros.

## Revisão v10

- QR Code de convite de amizade e grupo com biblioteca web e fallback por imagem.
- Convites com copiar código, copiar link e compartilhar pelo celular.
- Pedidos de amizade com chave estável para evitar notificações repetidas.
- Entrada em grupo por convite com pedido de aprovação.
- Ajustes de layout para reduzir rolagem horizontal e evitar necessidade de zoom negativo.
- Regras de segurança atualizadas para pedidos de entrada em grupo e alterações supervisionadas.
