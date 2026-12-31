# SOLO Reborn

Demonstração local independente. Na raiz do repositório, instale com `npm ci` e execute `npx vite reborn`. Para gerar a versão estática, use `npx vite build reborn` e sirva `reborn/dist` na raiz de uma origem separada.

O histórico de exemplo pode ser removido no Perfil. Os dados desta demonstração são locais e não são enviados ao Supabase. O JSON serve para exportação e não deve ser importado no SOLO original.

## Regras e escopo da versão experimental

- O cálculo de XP foi revisado. Os primeiros 12 níveis continuam usando 300 XP por nível; a partir daí o custo cresce em incrementos de 20 XP. Limites diários de 200 XP e 200 de dano são hipóteses para teste. O histórico permanece intacto, mas o nível e as recompensas são recalculados sobre ele.
- Cada treino novo guarda seu planejamento de séries. Treinos antigos sem esse campo continuam usando a ficha padrão como referência. IDs estáveis no catálogo das três fichas e normalização de nomes antigos preservam recordes de carga e repetições.
- Classes comuns podem ser escolhidas livremente. Monarca exige domínio das cinco especialidades. Cada classe tem um emblema, uma missão semanal e dois retratos próprios. O perfil permite alternar entre o traje da classe e a forma do nível. As missões de classe não alteram o XP.
- Medidas e datas são opcionais e armazenadas no navegador. Não determinam XP, classe ou forma do avatar. A comparação usa apenas os campos presentes nos dois registros.
- As quatro transformações de retrato, em ambos os avatares, são distintas. O mapa muscular oferece anatomia neutra ou avatar ilustrado, sem inferir composição corporal.
- Ainda não há sincronização real, migração de dados da produção nem validação com usuários. Não substituir o SOLO original por esta demonstração.
- Novos treinos guardam a versão da batalha. Fichas completas com afinidade rendem até 12 pontos de dano extra dentro do teto diário. Temporadas iniciadas com as regras anteriores mantêm a vida inicial de 500 HP.
- A primeira vitória contra cada tipo de chefe libera uma insígnia opcional junto ao nome. A seleção anterior de moldura é preservada com a mesma chave local. A coleção mostra a data da primeira vitória e a contagem por chefe.
- Após o primeiro treino próprio, os exemplos continuam armazenados até a remoção manual, mas saem do histórico exibido, dos recordes, do mapa muscular e dos cálculos de progressão. Os valores iniciais das fichas ainda são ilustrativos.
- A comparação usa a série de maior carga total de cada sessão, com desempate por repetições. O histórico anterior à sessão consultada é a única referência. Uma mudança em sentidos opostos é descrita como mudança de intensidade.
- Os graus de domínio de classe usam uma, duas e quatro vezes a meta original. Monarca acompanha o menor grau entre as cinco especialidades. Os graus não concedem XP.
