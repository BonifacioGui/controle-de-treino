# SOLO Reborn

Demonstração local independente. Na raiz do repositório, instale com `npm ci` e execute `npx vite reborn`. Para gerar a versão estática, use `npx vite build reborn` e sirva `reborn/dist` na raiz de uma origem separada.

O histórico de exemplo pode ser removido no Perfil. O armazenamento é local por padrão. A versão privada permite sincronização manual independente do Supabase. O JSON serve para exportação e não deve ser importado no SOLO original.

## Regras e escopo da versão experimental

- O cálculo de XP foi revisado. Os primeiros 12 níveis continuam usando 300 XP por nível; a partir daí o custo cresce em incrementos de 20 XP. Limites diários de 200 XP e 200 de dano são hipóteses para teste. O histórico permanece intacto, mas o nível e as recompensas são recalculados sobre ele.
- Cada treino novo guarda seu planejamento de séries. Treinos antigos sem esse campo continuam usando a ficha padrão como referência. IDs estáveis no catálogo das três fichas e normalização de nomes antigos preservam recordes de carga e repetições.
- Classes comuns podem ser escolhidas livremente. Monarca exige domínio das cinco especialidades. Cada classe tem um emblema, uma missão semanal e dois retratos próprios. O perfil permite alternar entre o traje da classe e a forma do nível. As missões de classe não alteram o XP.
- Medidas e datas são opcionais e armazenadas no navegador. Não determinam XP, classe ou forma do avatar. A comparação usa apenas os campos presentes nos dois registros.
- As quatro transformações de retrato, em ambos os avatares, são distintas. O mapa muscular oferece anatomia neutra ou avatar ilustrado, sem inferir composição corporal.
- Ainda não há migração de dados da produção nem validação com usuários. Não substituir o SOLO original por esta demonstração.
- Novos treinos guardam a versão da batalha. Fichas completas com afinidade rendem até 12 pontos de dano extra dentro do teto diário. Temporadas iniciadas com as regras anteriores mantêm a vida inicial de 500 HP.
- A primeira vitória contra cada tipo de chefe libera uma insígnia opcional junto ao nome. A seleção anterior de moldura é preservada com a mesma chave local. A coleção mostra a data da primeira vitória e a contagem por chefe.
- Após o primeiro treino próprio, os exemplos continuam armazenados até a remoção manual, mas saem do histórico exibido, dos recordes, do mapa muscular e dos cálculos de progressão. Os valores iniciais das fichas ainda são ilustrativos.
- A comparação usa a série de maior carga total de cada sessão, com desempate por repetições. O histórico anterior à sessão consultada é a única referência. Uma mudança em sentidos opostos é descrita como mudança de intensidade.
- Os graus de domínio de classe usam uma, duas e quatro vezes a meta original. Monarca acompanha o menor grau entre as cinco especialidades. Os graus não concedem XP.

## Progressão dupla opcional

Em Fichas, abra uma ficha e escolha **Editar exercícios e progressão**. Ative a progressão nos exercícios desejados e informe a faixa de repetições e o menor incremento de carga total disponível. A sugestão aparece no exercício e exige confirmação. É possível desfazer o preenchimento antes de editar ou concluir uma série.

- O histórico só serve de referência para a mesma ficha e exercício, com todas as séries previstas, carga uniforme positiva e sem exemplos. Uma edição da ficha tem precedência sobre o preenchimento pela sessão anterior.
- Ao concluir as séries do exercício, o registro de esforço é opcional. Sem ele, ou com esforço no limite, não há aumento sugerido. O esforço não altera XP nem recordes.
- Com folga e dentro da faixa, a proposta acrescenta uma repetição à primeira série com menos repetições. Duas sessões consecutivas com folga no topo da faixa e mesma carga permitem sugerir um passo de carga e reiniciar no mínimo.
- Quatro sessões com o mesmo total de repetições e esforço registrado igual (ou sempre ausente) geram um aviso de estabilidade. Duas quedas consecutivas no total suspendem o aumento sugerido. A comparação exige carga, ficha, faixa, incremento e séries planejadas iguais. Pular o exercício planejado ou mudar a meta interrompe a sequência. São regras experimentais locais, sem serviço de IA.

Durante o treino, as séries concluídas são comparadas com o histórico real do exercício em todas as fichas. O primeiro registro estabelece a referência. Uma carga inédita acima da máxima ou mais repetições em uma carga conhecida aparecem como PR provisório. Desmarcar a série recalcula o aviso. Os pontos só entram ao finalizar. A maior carga histórica aparece nos detalhes das últimas séries.

## Biblioteca e substituições

A biblioteca em Fichas reutiliza os 300 itens de exerciseCatalog e os guias por família de exerciseInstructions. Os guias são referências textuais compartilhadas entre variações. A busca consulta também músculos, equipamentos e apelidos. Os resultados de busca nunca são usados para associar recordes por semelhança.

- No editor, salve a troca para alterar a ficha. Durante o treino, a mudança vale apenas na sessão atual e só está disponível antes da primeira série registrada do exercício.
- A substituição preserva a quantidade de séries, exige a mesma família e grupo e exclui exercícios já presentes. Nem todo item da biblioteca tem uma alternativa compatível com as três fichas atuais.
- Carga e repetições vêm do último registro real da própria variação. Sem referência, os campos ficam vazios. A meta da variação anterior não é copiada.
- Os 17 movimentos iniciais preservam seus identificadores locais. A correspondência usa barra para os supinos reto e inclinado, a rosca direta e o tríceps na polia, e halteres para o crucifixo. Registros antigos genéricos não informam o equipamento usado. O ID local pullover continua sendo Pull-down de costas. O Pullover de peito recebe catalog:pullover.

## Batalha e evolução semanal

Com a gamificação ativa, Hoje leva ao Boss atual em Ascensão. O resumo anima a perda de vida do adversário ao finalizar o treino, respeitando a preferência de movimento reduzido. O histórico é estático.

Em Evolução, o relatório compara a semana desde segunda-feira até o dia atual com os mesmos dias da semana anterior. A opção de consultar a última semana fechada compara duas semanas completas. A melhor série por exercício usa o identificador da variação e a maior carga, com desempate por repetições. Ganhar carga e perder repetições é uma mudança de intensidade. Os recordes vêm do histórico completo e a frequência conta dias distintos.

## Backup e recuperação local

Em Perfil → Ajustes → Backup e recuperação, baixe o JSON versionado e guarde-o em local privado. O arquivo contém dados pessoais sem criptografia. Durante o treino, o mesmo painel está disponível no menu de saída. A importação também aceita o antigo JSON completo do Reborn. A revisão mostra o conteúdo antes de confirmar uma substituição integral.

O banco IndexedDB solo.reborn guarda o estado ativo. A primeira abertura migra a chave solo.reborn.1 e as cópias antigas sem removê-las. Há um ponto anterior rotativo para mudanças no histórico, nas medidas e nas fichas, marcação de séries e descarte de sessão. Outra cópia guarda o estado anterior à última restauração. Uma leitura inválida bloqueia a abertura normal e permite baixar o original. A recuperação de dados ilegíveis guarda o conteúdo bruto separadamente.

Essas cópias compartilham a cota e a vida útil do armazenamento do site. Limpar o navegador apaga todas elas. Os pontos podem incluir registros removidos depois. A revisão é conferida na mesma transação que salva os dados. Em caso de conflito, exporte o rascunho antes de recarregar. Não há recuperação remota ou migração da produção nesta versão.


## Persistência e sincronização manual

O IndexedDB separa perfil e revisão, sessão ativa, treinos, fichas e metas, medidas, pontos de recuperação e fila de alterações. Uma sessão concluída acrescenta um registro sem regravar os treinos anteriores. A fila mantém no máximo um aviso por área alterada, com revisão e data. Não inclui valores de medidas, nomes ou séries. Os rascunhos de séries ficam apenas no armazenamento local.

Em Perfil → Ajustes → Sincronizar dispositivos, confira os dados e confirme em cada aparelho com a mesma conta do ChatGPT. O envio é manual e integral, limitado a 12 MB. Não inclui exemplos, sessão ativa ou amigos. O histórico é aditivo, restaurar um backup local não apaga treinos da nuvem. Antes da substituição, o dispositivo preserva uma cópia para recuperação local. A vinculação impede sincronizar com outra conta nesse navegador, mas o armazenamento local continua acessível a quem usar o mesmo perfil do navegador.

O endpoint /api/reborn-sync só deve ser instalado atrás do gateway autenticado do Sites que controla o cabeçalho oai-authenticated-user-id. Nunca exponha esse Worker diretamente. O bucket privado BUCKET usa escrita condicional por versão. Se a versão mudar, refaça a conferência. Fichas, medidas e perfil usam a última base compartilhada para detectar conflitos. A versão estática funciona localmente sem esse serviço.

Para empacotar o Worker privado após gerar dist com Vite, execute no diretório reborn o comando node packageWorker.mjs <diretório-de-saída-separado>. O empacotamento inclui os recursos estáticos e a API em server/index.js.
