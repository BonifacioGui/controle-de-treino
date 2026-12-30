# SOLO • Experiência v2

Base da revisão em `bcb611c`. A branch usa a infraestrutura existente. Nenhum ambiente remoto é provisionado pelo build.

## Teste isolado

Use Node 22, `npm ci` e `npm run dev -- --mode beta` em uma origem exclusiva para a v2. O cliente Beta usa dados locais e desativa grupos. Separar a origem evita compartilhar IndexedDB, armazenamento local e service worker com outra instalação. Use dados fictícios ou uma cópia do JSON. Guarde o original fora do navegador.

1. Em Treinar, abra a frequência semanal e escolha uma meta. Troque a ficha sugerida e confirme que um dia recente continua sinalizado. A sugestão respeita a rotação, prioriza um grupo ausente há pelo menos dez dias e evita repetir os últimos dois dias quando há outra opção. A duração usa a mediana de até cinco sessões completas.
2. Registre duas sessões atingindo a faixa de repetições e informe o esforço. Confira a sugestão opcional de progressão, o ajuste ao incremento e a opção de desfazer. Confira o aviso após duas quedas consecutivas.
3. Confira Evolução. A comparação vai de segunda até o mesmo dia da semana anterior. O ganho exibido compara cargas máximas no mesmo modo. A distribuição considera um grupo por exercício. A previsão é uma volta da ficha, não uma meta semanal inferida.
4. Em Perfil, teste a seleção da classe desbloqueada. A classe fica neste dispositivo. O XP v5 vale para novos registros e mantém as versões de pontuação anteriores.
5. Salve uma versão local e baixe o JSON. Valide a restauração em outro perfil do navegador no Beta. O aparelho guarda até cinco versões manuais por conta. Fotos locais ficam fora do JSON e da nuvem. Quem usa o mesmo perfil do navegador pode acessá-las. Limpar os dados do site remove as cópias locais.

## Validação técnica

Execute `npm run lint`, `npm test`, `npm run build:beta` e `npm run build`. Para reproduzir o ensaio de grupos em PostgreSQL local sem instalar dependências no projeto, use em um shell POSIX

```sh
dir=$(mktemp -d)
npm install --prefix "$dir" @electric-sql/pglite@0.6.4
cp scripts/check-circles.mjs "$dir/"
node "$dir/check-circles.mjs"
```

O ensaio simula três contas e os papéis do Supabase. Para homologar com autenticação real, use um projeto Supabase separado e o cliente normal de desenvolvimento. A migração 202612290001_private_groups.sql cria tabelas e uma RPC. Cada pessoa pode participar de um grupo. Apelido, resumo semanal autodeclarado e ficha são compartilhados por ações distintas. O desafio reinicia na segunda-feira no fuso de São Paulo.

## Antes de publicar

- Testar a leitura incremental de histórico via PostgREST com dois aparelhos, concorrência, exclusão, perda de rede e reconexão. A primeira leitura é integral. Leituras seguintes consultam o índice completo de revisões e baixam registros alterados ou sem revisão. A fila e os rascunhos continuam no armazenamento original.
- Validar o PWA em aparelho de entrada com leitor de tela e pouco espaço. Os diagnósticos de sincronização são locais. Ainda não há telemetria remota.
- Revisar as orientações e os esquemas por família com profissional de educação física. São referências simplificadas, sem demonstração individual filmada.
- SOLO PRO é uma hipótese de preço sem assinatura, cobrança ou bloqueio de recuperação.
