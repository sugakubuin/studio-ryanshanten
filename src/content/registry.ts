import { lazy } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';

export type InternalContentModule = {
  default: ComponentType;
};

/**
 * サイト内コンテンツの登録口。
 * works.ts で hosting: 'internal' にした slug を、ここへ追加する。
 *
 * 例:
 *   import { lazy } from 'react';
 *   'my-game': lazy(() => import('./my-game')),
 *
 * フォルダ構成の目安:
 *   src/content/my-game/index.tsx  … default export の画面コンポーネント
 */
export const INTERNAL_CONTENT: Record<
  string,
  LazyExoticComponent<ComponentType>
> = {
  // サイト内作品を追加したら、このオブジェクトへ登録する。
  'aof-tournament': lazy(() => import('./aof-tournament')),
  'amu-poker': lazy(() => import('./amu-poker')),
};

export function getInternalContent(
  slug: string,
): LazyExoticComponent<ComponentType> | undefined {
  return INTERNAL_CONTENT[slug];
}
