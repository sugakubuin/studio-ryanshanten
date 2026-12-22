export type WorkCategory = 'game' | 'tool';

export interface StudioWork {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly kindLabel: string;
  readonly category: WorkCategory;
  readonly description: string;
  readonly url: string;
  readonly host: string;
}

export const STUDIO_WORKS: readonly StudioWork[] = [
  {
    id: 'poker-flipper',
    number: '01',
    title: 'Poker Flipper',
    kindLabel: 'Poker · Flip Tool',
    category: 'tool',
    description:
      '人数と座席名を設定し、スタッドのアップカードを含めすべてのカードを裏向きで配るポーカー用フリップツール。',
    url: 'https://pokerflipper.netlify.app',
    host: 'pokerflipper.netlify.app',
  },
  {
    id: 'bingo-simu',
    number: '02',
    title: 'ビンゴシミュレータ',
    kindLabel: 'Mahjong · Simulator',
    category: 'tool',
    description:
      '山10万本生成によるチューリップ期待値と分布、手牌からの向聴・打牌・受け入れ確認、AI推奨打牌つき一人麻雀練習。',
    url: 'https://bingo-simu.netlify.app',
    host: 'bingo-simu.netlify.app',
  },
  {
    id: 'chomp-simu',
    number: '03',
    title: 'Chomp',
    kindLabel: 'Abstract · Chocolate Game',
    category: 'game',
    description:
      '盤面のチョコレートを交互に食べ進め、最後の1マスを相手に押しつける二人用アブストラクトゲーム。',
    url: 'https://chomp-simu.netlify.app',
    host: 'chomp-simu.netlify.app',
  },
  {
    id: 'camel-up-online',
    number: '04',
    title: 'CAMEL UP ONLINE',
    kindLabel: 'Board Game · ver.1.1.4',
    category: 'game',
    description:
      'ラクダレースの展開を読み合い、勝敗に賭けるボードゲームをブラウザ上で遊べるオンライン版。',
    url: 'https://camel-up-game.netlify.app',
    host: 'camel-up-game.netlify.app',
  },
  {
    id: 'squadro',
    number: '05',
    title: 'Squadro',
    kindLabel: 'Abstract · 2P / CPU',
    category: 'game',
    description:
      '位置によって異なる1〜3マスの移動距離を読み、4つのコマを往復させる二人用戦略ボードゲーム。友達対戦・CPU対戦対応。',
    url: 'https://squadro-ver3.netlify.app',
    host: 'squadro-ver3.netlify.app',
  },
] as const;
