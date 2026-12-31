export type WorkCategory = 'game' | 'tool';
export type WorkHosting = 'external' | 'internal';

interface WorkBase {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly kindLabel: string;
  readonly category: WorkCategory;
  readonly description: string;
}

export interface ExternalWork extends WorkBase {
  readonly hosting: 'external';
  readonly url: string;
}

export interface InternalWork extends WorkBase {
  readonly hosting: 'internal';
  /** true なら、サイトのヘッダー・フッターなしで全画面表示する */
  readonly fullscreen?: boolean;
}

export type StudioWork = ExternalWork | InternalWork;

export interface NumberedWork {
  readonly work: StudioWork;
  readonly number: string;
}

/**
 * 作品カタログ。カード一覧と各作品ページは、すべてこの配列から生成する。
 *
 * 外部アプリを足すとき:
 *   hosting: 'external' と url を追加する。
 *
 * このサイト内にコンテンツを足すとき:
 *   1. hosting: 'internal' のエントリを追加する
 *   2. src/content/<slug>/ に React コンポーネントを置く
 *   3. src/content/registry.ts に slug を登録する
 *   公開URLは /works/<slug> になる。
 */
export const STUDIO_WORKS: readonly StudioWork[] = [
  {
    id: 'poker-flipper',
    slug: 'poker-flipper',
    title: 'Poker Flipper',
    kindLabel: 'Poker · Flip Tool',
    category: 'tool',
    hosting: 'external',
    description:
      '多種多様なルールでフリップができるポーカー用フリップツール。',
    url: 'https://pokerflipper.netlify.app',
  },
  {
    id: 'bingo-simu',
    slug: 'bingo-simu',
    title: 'ビンゴシミュレータ',
    kindLabel: 'Mahjong · Simulator',
    category: 'tool',
    hosting: 'external',
    description:
      '山10万本生成によるチューリップ期待値と分布、手牌からの向聴・打牌・受け入れ確認、AI推奨打牌つき一人麻雀練習。',
    url: 'https://bingo-simu.netlify.app',
  },
  {
    id: 'chomp-simu',
    slug: 'chomp',
    title: 'Chomp',
    kindLabel: 'Abstract · Chocolate Game',
    category: 'game',
    hosting: 'external',
    description:
      '盤面のチョコレートを交互に食べ進め、最後の1マスを相手に押しつける二人用アブストラクトゲーム。',
    url: 'https://chomp-simu.netlify.app',
  },
  {
    id: 'camel-up-online',
    slug: 'camel-up',
    title: 'CAMEL UP ONLINE',
    kindLabel: 'Board Game · ver.1.1.4',
    category: 'game',
    hosting: 'external',
    description:
      'ラクダレースの展開を読み合い、勝敗に賭けるボードゲームをブラウザ上で遊べるオンライン版。',
    url: 'https://camel-up-game.netlify.app',
  },
  {
    id: 'squadro',
    slug: 'squadro',
    title: 'Squadro',
    kindLabel: 'Abstract · 2P / CPU',
    category: 'game',
    hosting: 'external',
    description:
      '位置によって異なる1〜3マスの移動距離を読み、4つのコマを往復させる二人用戦略ボードゲーム。友達対戦・CPU対戦対応。',
    url: 'https://squadro-ver3.netlify.app',
  },
  {
    id: 'aof-tournament',
    slug: 'aof-tournament',
    title: 'AoF Tournament',
    kindLabel: 'Poker · Online Tournament',
    category: 'game',
    hosting: 'internal',
    fullscreen: true,
    description:
      'オールインかフォールドだけで勝ち残る、テキサスホールデムの簡略版トーナメント。2〜6人でリアルタイムに対戦できる。',
  },
  {
    id: 'amu-poker',
    slug: 'amu-poker',
    title: 'Amu Poker',
    kindLabel: 'Poker · Online Table',
    category: 'game',
    hosting: 'internal',
    fullscreen: true,
    description:
      'ベッティングなしで、複数のボードから勝負するボードを1つ選ぶポーカー。3〜6人でリアルタイムに対戦できる。',
  },
];

export function numberedWorks(
  works: readonly StudioWork[] = STUDIO_WORKS,
): readonly NumberedWork[] {
  return works.map((work, index) => ({
    work,
    number: String(index + 1).padStart(2, '0'),
  }));
}

export function findWorkBySlug(slug: string): StudioWork | undefined {
  return STUDIO_WORKS.find((work) => work.slug === slug);
}

export function workHref(work: StudioWork): string {
  return work.hosting === 'external' ? work.url : `/works/${work.slug}`;
}

export function hostingLabel(hosting: WorkHosting): string {
  return hosting === 'external' ? '外部アプリ' : 'サイト内';
}
