/**
 * DesignedPage — draws a planned public page from its ORDERED BLOCK LIST (`PAGE_BLOCKS` in `@/config/designs`).
 *
 * The page's workings are its generated hook (`@/lib/journey/pages/<Page>`), its look the blocks; a surface
 * writes nothing. The page's wrapper hands in the drawer of each block type IT has (`draw`) — a page never
 * carries the code of a block it does not show (a vote page loads no map). A block without a drawer
 * (`custom`: a section an agent writes behind a fixed contract — not built yet) draws nothing, never an
 * error: the rest of the page stays.
 */
import type { ComponentType, ReactNode } from 'react';
import type { DesignBlock } from '@/config/designs';
import { PAGES } from '@/config/pages';

/** What a block's drawer gets: the page's model (its hook's return), the block's design, the listed entity. */
export interface BlockProps { page: never; design: never; entity: string; after?: ReactNode }
export type BlockDrawers = Partial<Record<DesignBlock['type'], ComponentType<BlockProps>>>;

export function DesignedPage({ slug, blocks, page, draw }: { slug: string; blocks: DesignBlock[] | undefined; page: unknown; draw: BlockDrawers }) {
  const entity = PAGES[slug]?.sources.find(s => s.role === 'directory')?.entity ?? '';
  // K1: the display lists are drawn INSIDE the main block's frame, after it — one page, one shell
  const Display = draw.display;
  const after = Display ? (blocks ?? []).map((block, n) => (block.type === 'display'
    ? <Display key={`display-${n}`} page={page as never} design={block.design as never} entity={block.entity} /> : null)) : null;
  return (
    <>
      {(blocks ?? []).map((block, n) => {
        const Draw = draw[block.type];
        if (!Draw || !('design' in block) || block.type === 'display') return null;
        return <Draw key={n} page={page as never} design={block.design as never} entity={entity} after={after} />;
      })}
    </>
  );
}
