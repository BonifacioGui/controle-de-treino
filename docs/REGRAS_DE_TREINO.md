# Regras do treino e da progressão

## Registro

Uma sessão exige ao menos uma série concluída e válida. Se o usuário apagar um campo obrigatório de uma série confirmada, precisa confirmá-la novamente. Duração e distância devem ser positivas. Repetições são inteiras e positivas. A carga informada e a assistência podem ser zero. Exercícios com peso corporal dispensam carga.

Pular sem fazer nenhuma série marca o exercício como pulado. Encerrá-lo após registrar uma série preserva o trabalho realizado e deixa o treino parcial. A missão de velocidade exige treino completo.

## Comparações

O catálogo usa identificadores estáveis. O modo de carga faz parte da comparação. O equipamento só diferencia exercícios quando está identificado no cadastro ou no nome. Para dados antigos, o app usa nomes e equivalências conhecidas. Não é possível deduzir com certeza se uma carga antiga já registrada como total foi digitada por halter.

O app compara a sessão com as anteriores em ordem de data e horário. Usa a marca de registro guardada no resumo ou a última série com horário. Se não houver horário, mantém a ordem recebida para empates. A primeira marca estabelece uma referência.

O app reconhece carga, repetições com a mesma carga, volume da sessão por exercício, 1RM estimado em séries de até dez repetições, tempo, distância e redução de assistência com as mesmas repetições. Cada combinação de exercício e modo rende no máximo um PR por sessão, com indicação das métricas superadas.

## Recompensas da versão 3

A versão de pontuação fica em reportSnapshot.scoringVersion. O app preserva os valores persistidos das sessões antigas. O histórico exibido recalcula os resultados da versão 3 em ordem cronológica, sem regravar em massa a nuvem e sem conceder novamente as missões.

| Parcela | Critério |
|---|---|
| Sessão | 50 XP ao registrar ao menos uma série válida |
| Séries | 5 XP por série até 100 XP |
| Progressão | Até 75 XP proporcionais à fração de exercícios e modos com PR |
| Desempenho relativo | Até 50 XP pela média da melhor proporção frente às marcas anteriores, limitada a 100% por grupo. Uma estreia recebe a referência integral |
| Recordes | 10 XP por grupo com PR até 50 XP |
| Missões | Valor anunciado por cada missão concluída pela primeira vez |

O máximo antes das missões é 325 XP. O teto de 400 XP sugerido na auditoria não foi aplicado porque existem missões já anunciadas que concedem mais de 75 XP. Os atributos individuais mantêm a fórmula de volume anterior.

Nos novos bosses, a meta começa em 6.000 HP e cresce 250 HP por forma, até 7.000. A fração das séries previstas concluídas multiplica até 4.000 pontos de execução, 2.000 de desempenho relativo e 2.500 de progressão. Cada PR acrescenta 250 pontos, com limite de 1.000. A evolução considera vitórias na mesma ficha. O dano é reconstruído a partir das séries.

A sequência conta datas distintas. Permite dois dias de descanso entre treinos. Três dias de diferença entre datas ainda preservam a sequência.

## Verificação antes de publicar

1. Em uma conta de testes, registrar dois treinos offline e editar o primeiro. Reconectar e verificar se há duas sessões com identificadores diferentes.
2. Em dois aparelhos, abrir o mesmo treino com revisão, editar em ambos e sincronizar em sequência. Confirmar que a segunda escrita fica pendente quando a revisão remota mudou.
3. Testar perda de conexão após a confirmação remota e antes da resposta local. A nova leitura deve reconhecer a revisão já enviada.
4. Conferir sessões antigas sem horário, referências por halter e registros anteriores à coluna report_snapshot.

A proteção de revisão depende da presença de report_snapshot e de uma revisão observada. Para registros antigos sem identificação de sessão, a comparação por data, ficha, volume e duração é aproximada. Não há mesclagem automática de edições concorrentes.
