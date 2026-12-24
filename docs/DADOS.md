# Dados e navegação

As telas não chamam `api.get` direto: usam o que já está na memória da aba e se atualizam por trás.

| Arquivo | Para quê |
| --- | --- |
| `app/api/rotas.ts` | As leituras de cada tela. Tela nova entra aqui para ser carregada antes do toque |
| `app/api/dados.ts` | Ler (`useLista`, `useDados`, `useTotal`) e ajustar a tela (`mudar`, `noToque`) |
| `app/api/fila.ts` | Envios do `noToque`, um por vez e com novas tentativas |
| `app/components/navegacao/Navegacao.tsx` | Adianta as próximas telas e avisa quando algo não pôde ser salvo |

## Como salvar

- **Ação que pode ser repetida sem efeito extra** (excluir, marcar como X): use `noToque`. O resultado aparece no
  toque; se o servidor recusar, a tela volta ao que era e explica.
- **Cadastro ou edição com formulário:** espere o servidor, que valida os dados. Depois de um `PUT` confirmado,
  `mudar` ajusta a lista na hora.
- Não é preciso recarregar a lista depois de salvar: qualquer gravação faz a tela aberta se reler sozinha.

## Cuidados

- **Registro de atividades (LGPD):** leituras que a API registra, como exportar dados do membro e emitir recibo,
  ficam fora de `rotas.ts`. Só podem acontecer quando a pessoa pede.
- **Privacidade:** tudo fica só na memória da aba, nunca no disco. Sai dela:
  - ao sair da conta, em todas as abas;
  - quando a sessão é revogada ou a pessoa perde a permissão;
  - depois de 5 minutos, para telas fechadas.
