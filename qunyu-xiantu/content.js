/*
 * 群玉仙途 · 文案与数值内容
 * 境界、道悟、敌人、灵印说明都在这里；运算本身在 structures.js。
 */
(function (root, factory) {
  const api = factory();
  root.QY = root.QY || {};
  root.QY.Content = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const START_HP = 60;
  const HAND_SIZE = 5;
  const SHIELD_CAP = 12;
  const BASE_DAMAGE = 2;
  const HEAL_NORMAL = 7;
  const HEAL_BOSS = 11;
  const BOON_POOL_SIZE = 3;

  const boons = [
    {
      id: 'taiji', name: '太极心法', glyph: '太', tone: 'jade', pool: true,
      desc: '每回合首次证道，额外造成 1 点伤害。',
      flavor: '一阴一阳，谓之道。'
    },
    {
      id: 'lianzhu', name: '连珠诀', glyph: '珠', tone: 'gold', pool: true,
      desc: '同一回合第 3 次及之后的每次证道，额外造成 1 点伤害。',
      flavor: '大珠小珠落玉盘，声声皆是道音。'
    },
    {
      id: 'juling', name: '聚灵阵', glyph: '聚', tone: 'jade', pool: true,
      desc: '每回合手牌上限 +1。',
      flavor: '阵成，则四方灵气自来。'
    },
    {
      id: 'mingxin', name: '明心诀', glyph: '明', tone: 'gold', pool: true,
      desc: '同一回合前两次证道后，各抽 1 张灵印。',
      flavor: '心明则印生，印生则路长。'
    },
    {
      id: 'yijian', name: '一剑开天', glyph: '剑', tone: 'red', pool: true,
      desc: '仅用 1 张灵印证道时，额外造成 2 点伤害。',
      flavor: '大道至简，一剑足矣。'
    },
    {
      id: 'sancai', name: '三才归元', glyph: '才', tone: 'violet', pool: true,
      desc: '一次证道使用至少 3 张灵印时：额外造成 1 点伤害，并回复 2 点道心。',
      flavor: '三才相合，返本归元。'
    },
    {
      id: 'wuji', name: '无极印', glyph: '无', tone: 'blue', pool: true,
      desc: '每回合首次证道后，将本次最后打出的一张灵印收回手牌。',
      flavor: '无中生有，有复归无。'
    },
    {
      id: 'jingang', name: '金刚不坏', glyph: '刚', tone: 'gold', pool: true,
      desc: '受到的每次伤害减少 2 点（至少受到 1 点）。',
      flavor: '心若金刚，劫风不动。'
    },
    {
      id: 'huichun', name: '长春诀', glyph: '春', tone: 'jade', pool: true,
      desc: '每回合结束时，回复 2 点道心。',
      flavor: '一息尚存，春意不息。'
    },
    {
      id: 'xukong', name: '虚空藏', glyph: '虚', tone: 'blue', pool: true,
      desc: '每回合结束时，每有 1 张未使用的灵印，获得 2 点护体罡气（每回合至多 4 点，上限 12）。',
      flavor: '留白之处，自有回响。'
    },
    {
      id: 'changsheng', name: '长生诀', glyph: '寿', tone: 'gold', pool: true,
      desc: '最大道心 +8，并立刻回复 8 点道心。',
      flavor: '所求非寿，乃与道同久。'
    },
    {
      id: 'powang', name: '破妄符', glyph: '破', tone: 'red', pool: true,
      desc: '每场战斗开始时，获得 8 点护体罡气。',
      flavor: '妄念既破，先声夺人。'
    },
    {
      id: 'hunyuan', name: '混元一气', glyph: '混', tone: 'violet', pool: true,
      desc: '每次证道的基础伤害 +1。',
      flavor: '一生二，二生三，三生万物。'
    },
    {
      id: 'jubao', name: '聚宝诀', glyph: '宝', tone: 'gold', pool: true,
      desc: '此后每场战斗胜利后，额外回复 4 点道心。',
      flavor: '积土成山，积水成渊。'
    },
    {
      id: 'xisui', name: '洗髓丹', glyph: '洗', tone: 'jade', pool: false,
      desc: '最大道心 +6，并立刻回复 6 点道心。',
      flavor: '脱胎换骨，再向上一步。'
    }
  ];

  const realms = [
    {
      structureId: 'z6',
      order: 0,
      rank: '第一重',
      realm: '引气境',
      name: '六合轮',
      symbol: 'ℤ₆',
      structureName: '循环群 ℤ₆',
      shortMath: '循环群',
      accent: '#7ed9c1',
      accentRgb: '126, 217, 193',
      motif: 'hex',
      epigraph: '气行周天，六步一纪。加而不越其界，满六则归零。',
      intro: '群玉山脚，云雾锁住第一重天阶。石阶上刻着一圈圆环：六枚气珠首尾相衔，一圈走满，便回到起点。你忽然明白——这是「加法」的道场。',
      mathTitle: '循环群 ℤ₆ · 一个加法走天下',
      mathNote: '把 0 到 5 六个气数排成一个圆。唯一的法则是「相加后对 6 取余」：5 + 2 = 1，因为绕过一圈，又回到 1。0 是单位元，每个数都有自己的逆元。六步一循环，所以它叫循环群。',
      mathBullets: ['元素：0, 1, 2, 3, 4, 5', '运算：a + b（mod 6）', '单位元：0', '逆元：a 的逆元是 (6 − a) mod 6'],
      cultivationNote: '聚气如加法，周天如取模。走满一圈，不是失去，而是回到原点重新出发。',
      runeMeta: {
        add1: { name: '聚气', short: '+1', glyph: '+1', effect: '气数加 1，满 6 归零', tone: 'jade' },
        add2: { name: '行气', short: '+2', glyph: '+2', effect: '气数加 2，满 6 归零', tone: 'gold' },
        add3: { name: '通脉', short: '+3', glyph: '+3', effect: '气数加 3，满 6 归零', tone: 'blue' },
        add4: { name: '归元', short: '+4', glyph: '+4', effect: '气数加 4，满 6 归零', tone: 'violet' }
      },
      deck: ['add1', 'add1', 'add1', 'add2', 'add2', 'add3', 'add3', 'add4'],
      encounters: [
        {
          id: 'z6_guard', role: '守关', name: '雾岭石傀', epithet: '守山石傀', sigil: '傀',
          hp: 22, attack: 7, interval: 3, attackName: '山崩',
          quote: '顽石听经三百年，只学会了一件事——挡住来路。'
        },
        {
          id: 'z6_boss', role: '道主', name: '六合灵蟾', epithet: '轮回鼓手', sigil: '蟾',
          hp: 34, attack: 9, interval: 2, attackName: '六合潮', boss: true,
          quote: '它鼓一声，人间便是一次轮回。'
        }
      ]
    },
    {
      structureId: 'v4',
      order: 1,
      rank: '第二重',
      realm: '筑基境',
      name: '四象爻',
      symbol: 'V₄',
      structureName: '克莱因四元群 V₄',
      shortMath: '四元群',
      accent: '#e5c37b',
      accentRgb: '229, 195, 123',
      motif: 'four',
      epigraph: '两仪生四象，同消而异长；动一爻则变，动两爻则翻。',
      intro: '登上第二重，石阶分作阴阳两仪。狐仙的笑声从雾里传来：「同者为何相消，异者为何相生？」你看见四枚爻象在雾中翻转——原来这里的法则是「异或」。',
      mathTitle: '克莱因四元群 V₄ · 同消异长',
      mathNote: '两枚爻一上一下，一共有四种阵象：太阴、少阳、少阴、太阳。每张灵印翻转指定的爻：同者相消（1⊕1=0），异者相生（1⊕0=1）。这就是按位「异或」。每个非单位元与自己运算都会回到起点，所以 V₄ 是最小的非循环群。',
      mathBullets: ['元素：四象（两位二进制数）', '运算：逐位异或 XOR', '单位元：太阴（两爻皆阴）', '特点：每个元素的逆元都是它自己'],
      cultivationNote: '阴阳并非越多越好。同者相消，异者相长；减去多余的，才看见结构。',
      runeMeta: {
        low: { name: '动初爻', short: '初', glyph: '初', effect: '翻转下爻（最低位）', tone: 'jade' },
        high: { name: '动上爻', short: '上', glyph: '上', effect: '翻转上爻（高位）', tone: 'gold' },
        both: { name: '转两仪', short: '两仪', glyph: '两仪', effect: '同时翻转上爻与下爻', tone: 'red' }
      },
      deck: ['low', 'low', 'low', 'high', 'high', 'high', 'both', 'both'],
      encounters: [
        {
          id: 'v4_guard', role: '守关', name: '双生山魈', epithet: '同消异长', sigil: '魈',
          hp: 36, attack: 9, interval: 2, attackName: '裂风爪',
          quote: '两头山魈一唱一和：同者，消；异者，长。'
        },
        {
          id: 'v4_boss', role: '道主', name: '四象狐仙', epithet: '爻影弄人', sigil: '狐',
          hp: 48, attack: 11, interval: 2, attackName: '四象狐火', boss: true,
          quote: '它把四象玩弄于股掌，笑声里藏着两枚爻。'
        }
      ]
    },
    {
      structureId: 'd3',
      order: 2,
      rank: '第三重',
      realm: '金丹境',
      name: '三才阵',
      symbol: 'D₃',
      structureName: '二面体群 D₃（≅ S₃）',
      shortMath: '二面体群',
      accent: '#f09678',
      accentRgb: '240, 150, 120',
      motif: 'tri',
      epigraph: '三才既立，旋映生变；先后之序，不可轻移。',
      intro: '第三重天，三柄青铜剑悬成三角。剑阵轰然一转，又沿中轴翻映——同一组玉髓，竟能排出六种截然不同的阵象。「先旋后映，与先映后旋，可不一样。」一个剑灵冷冷地说。',
      mathTitle: '二面体群 D₃ · 非交换的起点',
      mathNote: '三枚灵石排成三角形，允许的操作是「顺时针旋转 120°」和「沿中轴翻映」。它们一共能变出 6 种阵象，构成 D₃（它和三元置换群 S₃ 同构）。把旋转记作 r、翻映记作 s，则 s r s = r⁻¹——先旋后映，结果并不等于先映后旋。',
      mathBullets: ['6 种阵象：rᵏ 与 rᵏs（k = 0, 1, 2）', '旋转：r³ = e', '翻映：s² = e', '非交换：rs ≠ sr'],
      cultivationNote: '同一张灵印，在不同的次序里会走向不同的结局。修行如此，代数亦如此。',
      runeMeta: {
        r1: { name: '顺旋', short: '顺', glyph: '↻', effect: '顺时针旋转 120°', tone: 'jade' },
        r2: { name: '逆旋', short: '逆', glyph: '↺', effect: '逆时针旋转 120°', tone: 'blue' },
        s: { name: '镜映', short: '映', glyph: '映', effect: '沿中轴左右翻映', tone: 'red' }
      },
      deck: ['r1', 'r1', 'r1', 'r2', 'r2', 's', 's', 's'],
      encounters: [
        {
          id: 'd3_guard', role: '守关', name: '青锋剑傀', epithet: '三叠剑意', sigil: '剑',
          hp: 52, attack: 11, interval: 2, attackName: '三叠斩',
          quote: '一剑化三才，三才化成一道冷光。'
        },
        {
          id: 'd3_boss', role: '道主', name: '三尸剑主', epithet: '斩序之刃', sigil: '煞',
          hp: 68, attack: 13, interval: 2, attackName: '三才俱灭', boss: true,
          quote: '斩去三尸，它便不再记得先后之序。'
        }
      ]
    },
    {
      structureId: 'd4',
      order: 3,
      rank: '第四重',
      realm: '元婴境',
      name: '四方印',
      symbol: 'D₄',
      structureName: '二面体群 D₄',
      shortMath: '二面体群',
      accent: '#c7a5f0',
      accentRgb: '199, 165, 240',
      motif: 'square',
      epigraph: '四方既定，八变周流；转映交错，阵在其中。',
      intro: '第四重天，云雾凝成一座四方高台。四枚灵石嵌在四角，旋转九十度、再旋、翻映……八种阵象轮转不休。魔君的声音从云上压来：「看懂了圆，就以为自己看懂了所有对称？」',
      mathTitle: '二面体群 D₄ · 正方形里的八种对称',
      mathNote: '四枚灵石放在正方形的四角。顺时针旋转 90°（记作 r）与左右翻映（记作 s）能生成 8 种阵象：r⁰, r, r², r³, s, rs, r²s, r³s。它和 D₃ 一样，仍是「一转一映」生成的两个家族——只是旋转的周期变成了 4。',
      mathBullets: ['8 种阵象', '旋转：r⁴ = e', '翻映：s² = e', '关系：s r s = r⁻¹'],
      cultivationNote: '圆与方，看似不同，却同由「一转一映」生成。所谓一通百通，是看见结构之间的相似。',
      runeMeta: {
        q1: { name: '右旋', short: '右', glyph: '↻', effect: '顺时针旋转 90°', tone: 'jade' },
        q2: { name: '回旋', short: '回', glyph: '↻', effect: '旋转 180°', tone: 'blue' },
        q3: { name: '左旋', short: '左', glyph: '↺', effect: '逆时针旋转 90°', tone: 'gold' },
        s: { name: '镜映', short: '映', glyph: '映', effect: '沿中轴左右翻映', tone: 'red' }
      },
      deck: ['q1', 'q1', 'q1', 'q2', 'q3', 's', 's', 's'],
      encounters: [
        {
          id: 'd4_guard', role: '守关', name: '镇岳魔将', epithet: '崩山之势', sigil: '岳',
          hp: 76, attack: 14, interval: 2, attackName: '崩山印',
          quote: '一座山压下来之前，总是先转一转。'
        },
        {
          id: 'd4_boss', role: '道主', name: '四方魔君', epithet: '执印之人', sigil: '魔',
          hp: 96, attack: 16, interval: 2, attackName: '四方寂灭', boss: true,
          quote: '四方既寂，谁是执棋之人？'
        }
      ]
    },
    {
      structureId: 'f5',
      order: 4,
      rank: '第五重',
      realm: '化神境',
      name: '混元域',
      symbol: '𝔽₅',
      structureName: '有限域 𝔽₅',
      shortMath: '有限域',
      accent: '#f7d784',
      accentRgb: '247, 215, 132',
      motif: 'penta',
      epigraph: '五数之内，自成天地；加减乘除，皆有其道。',
      intro: '最后一重天，没有石阶，只有五枚星辰悬在虚空。它们既相生，又相乘：添一、倍二、取余……加与乘在这里同时成立，连除法也有归处。威严的声音回荡在星海：「欢迎来到——混元域。」',
      mathTitle: '有限域 𝔽₅ · 五数天地',
      mathNote: '只有 0, 1, 2, 3, 4 五个数，却同时拥有加法与乘法，且所有运算都对 5 取余。每个非零数都有乘法逆元：2×3=1，4×4=1。加法成群、乘法成群，再加上分配律，这样的结构叫「域」。因为 5 是素数，ℤ/5ℤ 恰好就是一个有限域。',
      mathBullets: ['元素：0, 1, 2, 3, 4', '加法：a + b（mod 5）', '乘法：a × b（mod 5）', '乘法逆元：1⁻¹=1, 2⁻¹=3, 3⁻¹=2, 4⁻¹=4'],
      cultivationNote: '加与乘，是两种不同的「添」。当它们在同一片天地里彼此相容，便生出了域。',
      runeMeta: {
        add1: { name: '添一', short: '+1', glyph: '+1', effect: '当前数 +1（模 5）', tone: 'jade' },
        add2: { name: '添二', short: '+2', glyph: '+2', effect: '当前数 +2（模 5）', tone: 'gold' },
        add3: { name: '添三', short: '+3', glyph: '+3', effect: '当前数 +3（模 5）', tone: 'blue' },
        mul2: { name: '倍二', short: '×2', glyph: '×2', effect: '当前数 ×2（模 5）', tone: 'violet' },
        mul3: { name: '倍三', short: '×3', glyph: '×3', effect: '当前数 ×3（模 5）', tone: 'red' },
        mul4: { name: '倍四', short: '×4', glyph: '×4', effect: '当前数 ×4（模 5）', tone: 'gold' }
      },
      deck: ['add1', 'add1', 'add2', 'add3', 'mul2', 'mul2', 'mul3', 'mul4'],
      encounters: [
        {
          id: 'f5_guard', role: '守关', name: '守界天将', epithet: '五数镇守', sigil: '将',
          hp: 90, attack: 16, interval: 2, attackName: '天雷殛',
          quote: '此界五数，归我镇守。'
        },
        {
          id: 'f5_boss', role: '道主', name: '混元天劫', epithet: '最后一页', sigil: '劫',
          hp: 128, attack: 19, interval: 2, attackName: '混元雷劫', boss: true,
          quote: '雷声不是惩罚，是天地为你翻开最后一页。'
        }
      ]
    }
  ];

  const rules = [
    {
      step: '壹', title: '看清破绽',
      text: '敌人阵前那一枚发光的「破绽」，就是它的命门。破绽每次只显示一种阵象。'
    },
    {
      step: '贰', title: '落下灵印',
      text: '点击手牌，把灵印作用在「当前」阵象上。变化规则由本境界的代数结构决定；每张灵印只能使用一次。'
    },
    {
      step: '叁', title: '当前即破绽，证道！',
      text: '当「当前」与「破绽」完全相同，立刻证道成功并造成伤害。本回合内每次证道伤害递增：2、3、4……并重置阵盘、另换破绽。'
    },
    {
      step: '肆', title: '留意劫数',
      text: '一回合内可以连续出牌，直到你主动「结束回合」。每结束一回合，敌人的劫数减 1；归零时它便会出手。手牌会在新回合补满。'
    },
    {
      step: '伍', title: '择道悟而登阶',
      text: '战斗胜利后可从三张「道悟」中选一张，它会陪伴你走完余下的天阶。每次证道后，新破绽必定落在当前手牌能够抵达的范围里。'
    }
  ];

  const tips = [
    '证道前可以无限次「撤回」当前这一轮的落印，不丢牌，也不扣血。',
    '本回合下一击的基础伤害 = 2 + 当前连证次数。先把能连上的证道连起来，再结束回合。',
    '拿不准时按「天机盘」：行是当前阵象，列是灵印，格中是落印后的结果。',
    '不是每一张手牌都要打光。某些道悟会在你保留手牌时给予护体罡气。',
    '同一个敌人，不同的手牌顺序，可能带来完全不同的连证数。'
  ];

  const ending = {
    eyebrow: '天阶尽处 · 飞升',
    title: '飞升',
    paragraphs: [
      '最后一道雷劫散作漫天星火。你站在群玉山巅，忽然明白：所谓飞升，并不是离开这座山，而是终于看清了脚下每一级台阶。',
      '六合轮是圆的，四象爻是齐的，三才阵与四方印有先有后，混元域里五数相生。万物纷纭，无非结构；众生执念，不过未见其结构。',
      '你抬手，在虚空中轻轻写下一个等号。天光破晓，山门大开。'
    ],
    grades: [
      { minRatio: 0.7, title: '大罗金仙', seal: '上上', line: '道心圆融，八风不动。你已看见万物背后的结构。' },
      { minRatio: 0.4, title: '太乙真仙', seal: '上等', line: '道心如月，尚有圆缺。再走一程，便见全貌。' },
      { minRatio: 0, title: '群玉上仙', seal: '中等', line: '天阶已尽，道心犹热。能把这条路走完，本身就是一种证明。' }
    ]
  };

  const defeat = {
    title: '道心溃散',
    text: '天阶隐入云海，星火一寸寸暗下去。你并未陨落——只是这一次推演，尚未找到那条路。群玉山从不拒绝再来一次的人。'
  };

  const titleCopy = {
    eyebrow: '以算入道 · 抽象代数修仙录',
    tagline: '万物皆有其结构，结构之中，自有大道。',
    lede: '你偶得半卷《群玉真经》，其上不载吐纳口诀，只写着一行字：「群、环、域者，天地之骨架也。」为了看懂它，你踏上了群玉山的天阶。',
    facts: ['五重境界', '五种代数结构', '一局约 15 分钟', '无需数学基础']
  };

  return {
    START_HP: START_HP,
    HAND_SIZE: HAND_SIZE,
    SHIELD_CAP: SHIELD_CAP,
    BASE_DAMAGE: BASE_DAMAGE,
    HEAL_NORMAL: HEAL_NORMAL,
    HEAL_BOSS: HEAL_BOSS,
    BOON_POOL_SIZE: BOON_POOL_SIZE,
    boons: boons,
    realms: realms,
    rules: rules,
    tips: tips,
    ending: ending,
    defeat: defeat,
    titleCopy: titleCopy
  };
});
