// Tradução por regras do texto das cartas. Nomes de categorias, personagens e ataques ficam como no jogo.
// Uma linha com palavras por traduzir é mostrada no original, para não dar informação errada.
const AND = ' e ', T = '(?:AGL|TEQ|INT|STR|PHY)'
const list = s => s.replace(/,? (?:or|and) /g, m => /or/.test(m) ? ' ou ' : AND)
const chance = { Great: 'Probabilidade muito alta', High: 'Probabilidade alta', Medium: 'Probabilidade média', Rare: 'Probabilidade baixa', Low: 'Probabilidade baixa' }
const low = s => s[0].toLowerCase() + s.slice(1)
const ord = '(\\d+)(?:st|nd|rd|th)'
const Q = '§\\d+§', QS = `${Q}(?:(?:, | or | and )${Q})*`
const many = s => /, |or|and/.test(s)
const cat = s => (many(s) ? 'das categorias ' : 'da categoria ') + list(s)
const RAISE = { greatly: 'muito ', massively: 'imenso ' }

const R = [
  // estas têm de vir antes das regras gerais
  [/with an? (great|high|medium|rare|low) chance of/g, (_, c) => `com ${low(chance[c[0].toUpperCase() + c.slice(1)])} de`],
  [/and, within the turn activated,/g, 'e, no turno em que é ativada,'], [/within the turn activated/g, 'no turno em que é ativada'], [/attacks have a (\d+)% chance of becoming critical hits/g, 'os ataques têm $1% de probabilidade de ser críticos'],
  [new RegExp(`Randomly changes Ki Spheres of a certain Type \\((${T}(?: & ${T})*) excluded\\) to (\\w+) Ki Spheres`, 'g'), (_, x, t) => `Transforma as esferas de um tipo ao acaso (exceto ${x}) em esferas ${t === 'Rainbow' ? 'arco-íris' : t}`],
  [/If HP is (\d+)% or (more|less)/g, (_, n, k) => `Se o HP está a ${n}% ou ${k === 'more' ? 'mais' : 'menos'}`],
  [/Before receiving (\d+) attacks in battle/g, 'Antes de receber $1 ataques no combate'], [/turn\(s\)/g, 'turns'], [/when attacking an? (Super|Extreme) Class enemy/gi, 'ao atacar um inimigo da classe $1'], [new RegExp(`when attacking an? (${QS}) Category enemy`, 'gi'), (_, a) => `ao atacar um inimigo ${cat(a)}`],
  [/ for every turn passed/g, ' por cada turno que passa'], [/no more than -(\d+)%/g, 'mínimo -$1%'], [/Attacked enemy's/g, 'Inimigo atacado:'], [new RegExp(`When the Domain (${Q}) is active`, 'gi'), 'quando o Domínio $1 está ativo'],
  [/with at least (\d+) Ki Spheres? obtained/g, 'com pelo menos $1 esfera de Ki apanhada'], [/[Cc]an perform Reversible Exchange/g, 'pode fazer a troca reversível'], [new RegExp(`Every time the character performs (\\d+) or more (Super Attacks|attacks) in battle`, 'g'), (_, n, k) => `Sempre que a carta faz ${n} ou mais ${k === 'attacks' ? 'ataques' : 'super ataques'} no combate`], [/of stunning them/g, 'de os atordoar'], [/attacks effective against all Types/gi, 'ataques eficazes contra todos os tipos'], [/ with Guldo$/g, ' com Guldo'],
  [/Performs Potara Fusion/g, 'Faz a fusão Potara'], [/Performs Metamoran Fusion/g, 'Faz a fusão Metamoran'], [/Whenever guard is activated/g, 'Sempre que a guarda é ativada'], [/Stuns the attacked enemy/g, 'Atordoa o inimigo atacado'], [/Launches an additional attack$/g, 'Lança um ataque extra'], [/launches an additional Super Attack/g, 'lança um super ataque extra'],
  [/chance of nullifying it$/g, 'chance of o anular'], [/counters with tremendous power/g, 'contra-ataca com força tremenda'], [new RegExp(`With an? (${T}|Rainbow) Ki Sphere obtained`, 'g'), (_, t) => `Com uma esfera ${t === 'Rainbow' ? 'arco-íris' : t} apanhada`], [/For every (\d+) Ki Spheres obtained/g, 'Por cada $1 esferas de Ki apanhadas'], [/For every final blow delivered/g, 'Por cada golpe final dado'], [/Unable to attack/g, 'Não consegue atacar'], [/Revives with HP fully recovered/g, 'Ressuscita com o HP completo'], [/Revives with (\d+)% HP/g, 'Ressuscita com $1% do HP'], [/Ki \+(\d+) to (\d+) randomly/g, 'Ki +$1 a +$2 ao acaso'],
  [/after the character (receives|evades) (\d+) or more (?:enemy )?attacks(?: \(including Super Attacks\))? in battle/g, (_, k, n) => `depois de a carta ${k === 'receives' ? 'receber' : 'esquivar'} ${n} ou mais ataques no combate`], [/if the character receives an attack (\d+) or more times in battle/g, 'se a carta receber $1 ou mais ataques no combate'], [/after the character performs (\d+) or more (Super Attacks|attacks) in battle/g, (_, n, k) => `depois de a carta fazer ${n} ou mais ${k === 'attacks' ? 'ataques' : 'super ataques'} no combate`],
  [/after the Revival Skill is activated/g, 'depois de ser ativada a ressurreição'], [new RegExp(`creates the Domain (${Q})`, 'g'), 'cria o Domínio $1'], [/temporarily then causes/g, 'temporariamente e depois causes'],
  // condições
  [/Basic effect\(s\)/g, 'Efeito base'],
  [/Activates the Entrance Animation/g, 'Ativa a animação de entrada'],
  [/upon the character's entry/g, 'quando a carta entra'],
  [new RegExp(`(?:for|within) (\\d+) turns? from (?:the )?character's entry(?: turn)?`, 'gi'), (_, n) => `durante ${n} turno${n > 1 ? 's' : ''} a partir da entrada da carta`],
  [new RegExp(`for (\\d+) turns? from the start of battle`, 'gi'), (_, n) => `durante ${n} turno${n > 1 ? 's' : ''} desde o início do combate`],
  [new RegExp(`starting from the ${ord} turn from (?:the )?character's entry(?: turn)?`, 'gi'), 'a partir do $1.º turno desde a entrada da carta'],
  [new RegExp(`starting from the ${ord} turn from (?:the )?start of battle`, 'gi'), 'a partir do $1.º turno do combate'],
  [/starting from (?:the )?next attacking turn/gi, 'a partir do turno de ataque seguinte'],
  [/from the start of battle/g, 'desde o início do combate'],
  [new RegExp(`as the ${ord} or ${ord} attacker in (?:a|the) turn`, 'gi'), 'como $1.º ou $2.º a atacar no turno'],
  [new RegExp(`as the ${ord} attacker in (?:a|the) turn`, 'gi'), 'como $1.º a atacar no turno'],
  [new RegExp(`when the character is the ${ord}(?: or ${ord})? attacker`, 'gi'), (_, a, b) => `Quando a carta é a ${a}.ª${b ? ` ou ${b}.ª` : ''} a atacar`],
  [/at the start of each turn/gi, 'No início de cada turno'], [/at the start of (?:the )?turn/gi, 'no início do turno'], [/at the end of (?:the |each )?turn/gi, 'no fim do turno'],
  [/HP is (\d+)% or above/g, 'o HP é $1% ou mais'], [/HP is between (\d+)% and (\d+)%/g, 'o HP está entre $1% e $2%'], [/when HP is (\d+)% or more/gi, 'quando o HP é $1% ou mais'], [/when HP is (\d+)% or less/gi, 'quando o HP é $1% ou menos'], [/HP is (\d+)% or less/g, 'o HP é $1% ou menos'],
  [/the more HP remaining/gi, 'Quanto mais HP restar'], [/the less HP remaining/gi, 'Quanto menos HP restar'],
  [/when activating the Active Skill/gi, 'ao ativar a Active Skill'],
  [/when attacking with (\d+) or more Ki Spheres obtained/gi, 'ao atacar com $1 ou mais esferas de Ki apanhadas'],
  [/when attacking with (\d+) or more Ki/gi, 'ao atacar com $1 ou mais de Ki'], [/when attacking with (\d+) Ki/gi, 'ao atacar com $1 de Ki'],
  [/when receiving an? (Ki Blast|Unarmed|Physical|Melee) Super Attack/gi, (_, k) => `ao receber um super ataque do tipo ${k}`],
  [/when receiving an attack with (\d+) or more Ki/gi, 'ao receber um ataque com $1 ou mais de Ki'],
  [/when receiving an? Super Attack/gi, 'ao receber um super ataque'], [/when receiving an? normal attack/gi, 'ao receber um ataque normal'], [/when receiving an attack/gi, 'ao receber um ataque'],
  [/when attacking/gi, 'ao atacar'], [/before attacking/gi, 'antes de atacar'], [/before receiving an attack/gi, 'antes de receber um ataque'],
  [/for every attack received or evaded/gi, 'Por cada ataque recebido ou esquivado'], [/for every attack received/gi, 'Por cada ataque recebido'], [/for every attack evaded/gi, 'Por cada ataque esquivado'],
  [/for every Super Attack performed/gi, 'Por cada super ataque feito'], [/for every attack performed/gi, 'Por cada ataque feito'],
  [/after receiving or evading an attack/gi, 'Depois de receber ou esquivar um ataque'], [/after receiving an attack/gi, 'depois de receber um ataque'], [/after evading an attack/gi, 'depois de esquivar um ataque'],
  [/after the character receives an attack (\d+) or more times in battle/gi, 'depois de a carta receber $1 ou mais ataques no combate'], [/after the character receives an attack/gi, 'depois de a carta receber um ataque'],
  [/after receiving (\d+)( or more)? attacks in battle/gi, (_, n, m) => `depois de receber ${n}${m ? ' ou mais' : ''} ataques no combate`],
  [/after evading (\d+)( or more)? attacks in battle/gi, (_, n, m) => `depois de esquivar ${n}${m ? ' ou mais' : ''} ataques no combate`],
  [/after performing (\d+)( or more)? Super Attacks in battle/gi, (_, n, m) => `depois de fazer ${n}${m ? ' ou mais' : ''} super ataques no combate`],
  [/after performing (\d+)( or more)? attacks in battle/gi, (_, n, m) => `depois de fazer ${n}${m ? ' ou mais' : ''} ataques no combate`],
  [/if the character performs (\d+) or more Super Attacks in battle/g, 'se a carta fizer $1 ou mais super ataques no combate'],
  [/after guard is activated/gi, 'Depois de a guarda ser ativada'], [/after delivering a final blow/gi, 'Depois de dar o golpe final'],
  [/after the enemy launches a Super Attack at the character/gi, 'Depois de o inimigo lançar um super ataque à carta'],
  [/after the character's or an ally's Revival Skill is activated/gi, 'Depois de ser ativada a ressurreição da carta ou de um aliado'], [/after the character's Revival Skill is activated/gi, 'Depois de ser ativada a ressurreição da carta'],
  // super ataques condicionais
  [new RegExp(`Condition: When the ${ord} attack in the turn is a Super Attack performed with (\\d+) Ki, (\\d+)% chance for the Super Attack to become an EX Super Attack`, 'g'), 'Condição: se o $1.º ataque do turno é um super ataque com $2 de Ki, $3% de probabilidade de passar a super ataque EX'],
  [new RegExp(`Condition: When the ${ord} attack in the turn is a Super Attack that performs a critical hit, (\\d+)% chance for the Super Attack to become an EX Super Attack`, 'g'), 'Condição: se o $1.º ataque do turno é um super ataque crítico, $2% de probabilidade de passar a super ataque EX'],
  [/Condition: When a Super Attack is launched as an additional attack, (\d+)% chance for the Super Attack to become an EX Super Attack/g, 'Condição: se o super ataque é um ataque extra, $1% de probabilidade de passar a super ataque EX'],
  [/when Ki is (\d+) or more/gi, 'quando o Ki é $1 ou mais'], [/when Ki is (\d+)/gi, 'quando o Ki é $1'],
  [new RegExp(`with an ally whose name includes (${QS})( \\([^)]*excluded\\))?`, 'g'), (_, a, x) => `com um aliado com ${list(a)} no nome${x ?? ''}`], [new RegExp(`with (?:another|an?) (${QS}) Category ally`, 'g'), (_, a) => `com um aliado ${cat(a)}`],
  [/raises (Super|Extreme) Class allies' (ATK & DEF|ATK|DEF) by (\d+)%/gi, 'aumenta $2 dos aliados da classe $1 em $3%'], [new RegExp(`raises (${QS}) Category allies' (ATK & DEF|ATK|DEF) by (\\d+)%`, 'gi'), (_, a, k, p) => `aumenta ${k} dos aliados ${cat(a)} em ${p}%`], [/raises all allies' (ATK & DEF|ATK|DEF) by (\d+)%/gi, 'aumenta $1 de todos os aliados em $2%'],
  [/while sacrificing (\d+)% HP/g, 'à custa de $1% do HP'], [/For every turn passed/gi, 'Por cada turno que passa'], [/guarding all attacks/g, 'bloquear (guarda) todos os ataques'],
  [/When the target enemy is in the following status: /gi, 'Quando o inimigo alvo está no estado: '], [/directs enemy's attacks? towards the character/gi, 'atrai os ataques do inimigo para si'], [/Gets serious/g, 'Fica a sério'], [/Unveils power/g, 'Revela o seu poder'],
  [/performs? a critical hit/gi, 'faz um crítico'], [/all attacks become critical hits/gi, 'todos os ataques são críticos'], [/all attacks are critical hits/gi, 'todos os ataques são críticos'],
  [/Changes all Ki Spheres to (\w+) Ki Spheres/gi, (_, t) => `transforma todas as esferas em ${t === 'Rainbow' ? 'arco-íris' : t}`], [/Changes all Ki Spheres to (\w+) & Rainbow Ki Spheres/gi, 'transforma todas as esferas em $1 e arco-íris'],
  [/once per turn/g, 'uma vez por turno'], [/when (?:the )?team includes all five Types/gi, 'quando a equipa tem os cinco tipos'],
  // equipa
  [new RegExp(`per (${QS}) Category ally whose name includes (${QS})`, 'gi'), (_, a, b) => `Por cada aliado ${cat(a)} com ${list(b)} no nome`],
  [new RegExp(`per ally whose name includes (${QS})( \\([^)]*excluded\\))?`, 'gi'), (_, a, x) => `Por cada aliado com ${list(a)} no nome${x ?? ''}`],
  [new RegExp(`per (?:other )?(${QS}) Category ally`, 'gi'), (_, a) => `por cada aliado ${cat(a)}`], [/per (Super|Extreme) Class ally/gi, 'por cada aliado da classe $1'],
  [new RegExp(`per (${QS}) Category enemy`, 'gi'), (_, a) => `por cada inimigo ${cat(a)}`],
  [/\(depending on which Category has more members\)/g, '(conta a categoria com mais membros)'], [/\(self excluded\)/g, '(exceto a própria)'], [/ \(([^()]*), etc\. excluded\)/g, ' (exceto $1, etc.)'], [/ \(([^()]*) excluded\)/g, ' (exceto $1)'],
  [/when all allies belong to both the /gi, 'Quando todos os aliados pertencem às duas categorias, '], [new RegExp(`when all allies (?:belong to|are) (?:the )?(${QS}) Categor(?:y|ies)(?: allies)?`, 'gi'), (_, a) => `quando todos os aliados são ${cat(a)}`],
  [new RegExp(`when there (?:is|are) another (\\d+) or more (${QS}) Category allies`, 'gi'), (_, n, a) => `quando há outros ${n} ou mais aliados ${cat(a)}`],
  [new RegExp(`(\\d+) or more (${QS}) Category allies (?:are )?on the team`, 'gi'), (_, n, a) => `${n} ou mais aliados ${cat(a)} estão na equipa`],
  [new RegExp(`when there is another (${QS}) Category ally`, 'gi'), (_, a) => `quando há outro aliado ${cat(a)}`], [new RegExp(`when there is an? (${QS}) Category ally`, 'gi'), (_, a) => `quando há um aliado ${cat(a)}`],
  [new RegExp(`when there is (an(?:other)?|a) (ally|enemy) whose name includes (${QS})`, 'gi'), (_, k, w, a) => `quando há ${/other/.test(k) ? 'outro' : 'um'} ${w === 'ally' ? 'aliado' : 'inimigo'} com ${list(a)} no nome`],
  [new RegExp(`when there is an? (${QS}) Category enemy`, 'gi'), (_, a) => `quando há um inimigo ${cat(a)}`], [/when there is an? (Super|Extreme) Class enemy/gi, 'quando há um inimigo da classe $1'], [/when there is another (Super|Extreme) Class ally/gi, 'quando há outro aliado da classe $1'],
  [/when there are another /gi, 'quando há outros '], [/when there are /gi, 'quando há '],
  [new RegExp(`(\\d+)( or more)? (${QS}) Category allies`, 'g'), (_, n, m, a) => `${n}${m ? ' ou mais' : ''} aliados ${cat(a)}`], [/(\d+)( or more)? (Super|Extreme) Class allies/g, (_, n, m, c) => `${n}${m ? ' ou mais' : ''} aliados da classe ${c}`],
  [/when (?:the )?team includes all five Types/gi, 'quando a equipa tem os cinco tipos'], [/when (?:the )?team includes all five (Super|Extreme) Types/gi, 'Quando a equipa tem os cinco tipos $1'], [/when (?:the )?team includes Super & Extreme Classes/gi, 'quando a equipa tem as classes Super e Extreme'],
  [/when facing only (\d+) enem(?:y|ies)/gi, 'quando só há $1 inimigo'], [/when facing (\d+) or more enemies/gi, 'quando há $1 ou mais inimigos'],
  [/attacking in the same turn/g, 'a atacar no mesmo turno'], [/ (?:are |is )?on the team/g, ' na equipa'],
  // esferas
  [/(\d+) or more Rainbow Ki Spheres obtained/g, '$1 ou mais esferas arco-íris apanhadas'], [new RegExp(`(\\d+) or more (${T}) Ki Spheres obtained`, 'g'), '$1 ou mais esferas $2 apanhadas'], [/(\d+) or more Type Ki Spheres obtained/g, '$1 ou mais esferas de tipo apanhadas'], [/(\d+) or more Ki Spheres obtained/g, '$1 ou mais esferas de Ki apanhadas'],
  [/(?:for every|per) Rainbow Ki Sphere obtained/gi, 'por cada esfera arco-íris apanhada'], [new RegExp(`(?:for every|per) (${T}) Ki Sphere obtained`, 'gi'), 'por cada esfera $1 apanhada'], [/(?:for every|per) Type Ki Sphere obtained/gi, 'por cada esfera de tipo apanhada'], [/(?:for every|per) Ki Sphere of (?:the )?character's Type obtained/gi, 'por cada esfera do tipo da carta apanhada'], [/(?:for every|per) Ki Sphere obtained/gi, 'por cada esfera de Ki apanhada'],
  [/Receives an additional Ki \+(\d+)/g, 'Ki +$1 extra'], [/Randomly changes Ki Spheres of a certain Type to\s+Rainbow Ki Spheres/g, 'Transforma as esferas de um tipo ao acaso em esferas arco-íris'], [new RegExp(`Randomly changes Ki Spheres of a certain Type(?: \\((${T}) excluded\\))? to\\s+(${T}) Ki Spheres`, 'g'), (_, x, t) => `Transforma as esferas de um tipo ao acaso${x ? ` (exceto ${x})` : ''} em esferas ${t}`], [new RegExp(`Changes Ki Spheres: (${T}) to (${T}|Rainbow)`, 'g'), (_, a, b) => `Transforma esferas ${a} em ${b === 'Rainbow' ? 'arco-íris' : b}`], [new RegExp(`(?:C|c)hanges (${T}) Ki Spheres to (${T}|Rainbow) Ki Spheres`, 'g'), (_, a, b) => `Transforma esferas ${a} em ${b === 'Rainbow' ? 'arco-íris' : b}`],
  // efeitos
  [/(\w+) chance of launching an additional Super Attack/g, (m, c) => chance[c] ? `${chance[c]} de lançar um super ataque extra` : m], [/Launches an additional Super Attack/g, 'Lança um super ataque extra'], [/Launches (\d+) additional Super Attacks/g, 'Lança $1 super ataques extra'],
  [/Launches (an|\d+) additional attacks?(, each of which| that) has a (great|high|medium|rare|low) chance of becoming a Super Attack/g, (_, n, e, c) => `Lança ${n === 'an' ? 'um ataque extra' : `${n} ataques extra`}${/each/.test(e) ? ', cada um' : ''} com ${low(chance[c[0].toUpperCase() + c.slice(1)])} de se tornar super ataque`],
  [/(Great|High|Medium|Rare|Low) chance of nullifying it and countering with tremendous power/g, (_, c) => `${chance[c]} de o anular e contra-atacar com força tremenda`],
  [/(Great|High|Medium|Rare|Low) chance of /g, (_, c) => `${chance[c]} de `], [/\b[Cc]hance of /g, m => m[0] === 'C' ? 'Probabilidade de ' : 'probabilidade de '],
  [/performing a critical hit/g, 'fazer um crítico'], [/evading enemy's attacks?(?: \(including Super Attacks?\))?/g, m => 'esquivar o ataque inimigo' + (/incl/.test(m) ? ' (incluindo supers)' : '')], [/evading an attack/g, 'esquivar um ataque'], [/turning into Giant Ape/g, 'se transformar em Macaco Gigante'],
  [/stunning the (?:attacked )?enemy/g, 'atordoar o inimigo'], [/stunning/g, 'atordoar'], [/sealing (?:the )?(?:attacked )?(?:enemy's )?Super Attacks?/g, 'selar o super ataque do inimigo'],
  [/[Dd]amage reduction rate/g, m => m[0] === 'D' ? 'Redução de dano' : 'redução de dano'],
  [/Performs a critical hit/gi, 'Faz um crítico'], [/Guards all attacks/gi, 'Bloqueia (guarda) todos os ataques'], [/Attacks are effective against all Types/gi, 'Ataques eficazes contra todos os tipos'], [/Attacks guaranteed to hit/gi, 'Os ataques acertam sempre'],
  [/Foresees enemy's\s+Super\s+Attack/gi, 'Prevê o super ataque inimigo'], [/Interrupts the attacked enemy/gi, 'Interrompe o inimigo atacado'], [/Disables the enemy's guard/gi, 'Anula a guarda do inimigo'], [/disables enemy's action once within the turn/gi, 'anula a ação do inimigo uma vez nesse turno'], [/Disables enemy's action/gi, 'Anula a ação do inimigo'],
  [/Seals the attacked enemy's Super Attacks?/gi, 'Sela o super ataque do inimigo atacado'], [/Seals all (Super|Extreme) Class enemies' Super Attacks/gi, 'Sela os super ataques de todos os inimigos da classe $1'], [/Seals enemy's Super Attacks?/gi, 'Sela o super ataque do inimigo'], [/Evades enemy's attacks?/gi, 'Esquiva o ataque inimigo'], [/Survives K\.O\. attacks/gi, 'Sobrevive a golpes fatais'],
  [/Recovers? HP with sweet treats/gi, 'Recupera HP com doces'], [/Recovers? (\d+)%(?: of)? HP/gi, 'Recupera $1% do HP'], [/Recovers? (\d+) HP/gi, 'Recupera $1 de HP'], [/Nullifies/g, 'Anula'], [/Transforms/g, 'Transforma-se'], [/Exchanges with another character/g, 'Troca com outra personagem'],
  [new RegExp(`Creates the Domain (${Q})`, 'g'), 'Cria o Domínio $1'], [/Delays a single targeted enemy's attack/g, 'Atrasa o ataque de um inimigo'],
  // super ataques
  [/(Greatly |Massively |greatly |massively )?([Rr])aises (allies' )?(ATK & DEF|ATK|DEF)(?: by (\d+)%)?/g, (_, g, r, al, k, p) => `${(g ? /[GM]/.test(g[0]) : r === 'R') ? 'Aumenta' : 'aumenta'} ${RAISE[g?.trim().toLowerCase()] ?? ''}${al ? 'dos aliados ' : ''}${k}${p ? ` em ${p}%` : ''}`],
  [/(Greatly |Massively |greatly |massively )?([Ll])owers (ATK & DEF|ATK|DEF)(?: by (\d+)%)?/g, (_, g, l, k, p) => `${(g ? /[GM]/.test(g[0]) : l === 'L') ? 'Baixa' : 'baixa'} ${RAISE[g?.trim().toLowerCase()] ?? ''}${k}${p ? ` em ${p}%` : ''}`],
  [/damage (?=with an? \w+ chance|and |at|while|e )/g, 'damage to enemy '], [/([Cc])auses mass damage to all enemies/g, '$1ausa dano em massa a todos os inimigos'], [/([Cc])auses (?:(low|mass|huge|extreme|destructive|supreme|immense|ultimate|super-ultimate|super-intense|colossal|mega-colossal) )?damage(?: to (?:all enemies|(?:the )?enemy))?/g, (m, c, k) => `${c === 'C' ? 'Causa' : 'causa'} dano ${({ low: 'baixo', mass: 'em massa', huge: 'enorme', extreme: 'extremo', destructive: 'destrutivo', supreme: 'supremo', immense: 'imenso', ultimate: 'máximo (ultimate)', 'super-ultimate': 'máximo (super-ultimate)', 'super-intense': 'super-intenso', colossal: 'colossal', 'mega-colossal': 'mega-colossal' })[k] ?? ''}${/all enemies/.test(m) ? ' a todos os inimigos' : ''}`.trimEnd()],
  [/with an? (great|high|medium|rare|low) chance of/g, (_, c) => `com ${low(chance[c[0].toUpperCase() + c.slice(1)])} de`], [/with an? (\d+)% chance of/g, 'com $1% de probabilidade de'], [/stuns the enemy/g, 'atordoa o inimigo'], [/seals (?:the )?(?:enemy's )?Super Attack/g, 'sela o super ataque'],
  [/within the turn activated, all attacks become critical hits/g, 'no turno em que é ativada, todos os ataques são críticos'], [/within the turn activated/g, 'no turno em que é ativada'], [/attacks have a (\d+)% chance of becoming critical hits/g, 'os ataques têm $1% de probabilidade de ser críticos'],
  [/Condition: Can be activated/g, 'Condição: pode ser ativada'], [/Condition: Activated/g, 'Condição: ativa-se'], [/Can be activated/g, 'Pode ser ativada'], [/\(once only, be it before or after Reversible Exchange\)/g, '(só uma vez, antes ou depois da troca reversível)'], [/\(once only\)/g, '(só uma vez)'], [/\(up to once within (?:a|the) turn\)/g, '(no máximo uma vez por turno)'], [/\(up to (\d+) times?\)/g, '(até $1 vezes)'],
  // quem recebe
  [new RegExp(`(${QS}) Category allies'`, 'g'), (_, a) => `Aliados ${cat(a)}:`], [/All allies'/g, 'Todos os aliados:'], [/all allies'/g, 'todos os aliados:'], [/(Super|Extreme) Class allies'/g, 'Aliados da classe $1:'], [new RegExp(`(${T}) Type allies'`, 'g'), 'Aliados do tipo $1:'], [/(Super|Extreme) Class enemies'/g, 'Inimigos da classe $1:'], [/All enemies'/g, 'Todos os inimigos:'], [/allies'/g, 'aliados:'],
  [new RegExp(`for allies whose names include (${QS})`, 'g'), (_, a) => `para aliados com ${list(a)} no nome`],
  [new RegExp(`plus an additional (.+?) for characters who also belong to the (${QS}) Categor(?:y|ies)`, 'g'), (_, x, a) => `mais ${x} para quem também é ${cat(a)}`], [/plus an additional (.+?) for characters who are also (Super|Extreme) Class/g, 'mais $1 para quem também é da classe $2'], [/plus an additional/g, 'mais'],
  [new RegExp(`(${QS}) Category or ((?:Super |Extreme )?${T}) Type`, 'g'), (_, a, t) => `Cartas ${cat(a)} ou do tipo ${t}:`], [new RegExp(`(${QS}) Category(?= (?:Ki|HP|ATK|DEF))`, 'g'), (_, a) => `Cartas ${cat(a)}:`], [/All Types(?= (?:Ki|HP|ATK|DEF))/g, 'Todos os tipos:'], [new RegExp(`((?:Super |Extreme )?${T}) Type(?= (?:Ki|HP|ATK|DEF))`, 'g'), 'Tipo $1:'], [new RegExp(`(${T}) Type enemies'`, 'g'), 'Inimigos do tipo $1:'], [new RegExp(`((?:${T}, )*${T} & ${T}) Types(?= (?:Ki|HP|ATK|DEF))`, 'g'), 'Tipos $1:'], [/all Types(?= (?:Ki|HP|ATK|DEF))/g, 'todos os tipos:'], [/(Super|Extreme) Type allies'/g, 'Aliados de tipo $1:'], [/(Super|Extreme) Class(?= (?:Ki|HP|ATK|DEF))/g, 'Classe $1:'],
  [new RegExp(`(${QS}) Categories`, 'g'), (_, a) => list(a)], [new RegExp(`(${QS}) Category`, 'g'), (_, a) => `categoria ${list(a)}`],
  // resto
  [/for (\d+) turns?/g, (_, n) => `durante ${n} turno${n > 1 ? 's' : ''}`], [/within (?:the|a) turn/g, 'nesse turno'], [/temporarily/g, 'temporariamente'], [/in battle/g, 'no combate'], [/up to/g, 'até'], [/\bor more\b/g, 'ou mais'], [/\bor less\b/g, 'ou menos'],
  [/, or /g, ', ou '], [/; or /g, '; ou '], [/^or /g, 'ou '], [/ or /g, ' ou '], [/,? and /g, AND], [/\bwhen\b/g, 'quando'], [/\bWhen\b/g, 'Quando'], [/\bto enemy\b/g, 'ao inimigo'],
]
const ENGLISH = /(?<!\p{L})(?:the|with|when|who|whose|attacks?|attacking|enem(?:y|ies)|ally|allies|turns?|chance|after|before|from|launch\w*|receiv\w*|perform\w*|for|by|is|are|has|of|and|or|every|per|all|damage|obtained|character's?|Spheres?|Category|Type|Class|activat\w*|chang\w*|becom\w*|while|that|it|be|can|in|on|at|an|to|starting|excluded|if|which|been|their|them|same|other|both|than|into|not)(?!\p{L})/iu

function line(s) {
  const kept = [], hide = t => t.replace(/"[^"]+"/g, m => `§${kept.push(m) - 1}§`)
  let t = hide(s)
  for (const [a, b] of R) t = t.replace(a, b)
  if (ENGLISH.test(t.replace(/\([^)]*\)/g, x => /exceto/.test(x) ? '' : x))) return null
  t = t.replace(/(?<=(?: e|,|;|:|[↑↓%]|EX) )(Prevê|Lança|Faz|Bloqueia|Ataques|Anula|Recupera|Sela|Interrompe|Esquiva|Sobrevive|Transforma|Os ataques|Atrasa|Cria|Redução|Troca|Fica|Revela|Pode|Quando|Por cada|Depois)/g, m => m[0].toLowerCase() + m.slice(1))
  t = t.replace(/§(\d+)§/g, (_, i) => kept[i])
  return t.replace(/^((?:\*|- |\[[1x∞]+\] )*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase())
}
export const stats = { ok: 0, bad: [] }
export function pt(text = '') {
  const title = text.match(/^\*\*.+?\*\*\s*/)?.[0] ?? ''
  // A fonte parte frases a meio: junta tudo o que não começa um ponto, uma condição ou um título.
  return title + text.slice(title.length).replace(/\s*\n+(?!\s*(?:-|\*|Condition:|\n))\s*/g, ' ').split('\n').map(l => {
    if (!l.trim()) return l
    const t = line(l)
    t === null ? stats.bad.push(l) : stats.ok++
    return t ?? l
  }).join('\n')
}
