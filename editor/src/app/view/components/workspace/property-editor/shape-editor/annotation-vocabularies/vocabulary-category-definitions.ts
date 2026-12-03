import {
  LucideImage,
  LucideMail,
  LucideListTree,
  LucideUsers,
  LucideSquarePen,
  LucideLink,
  LucideLanguages,
  LucidePanelsTopLeft,
  type LucideIconData,
} from '@lucide/angular';

import { type VocabularyCategory } from './annotation-vocabularies';
import { lucideMask } from '../../../../../../utils/lucide-mask';

export interface VocabularyCategoryDefinition {
  readonly id: VocabularyCategory;
  readonly icon: LucideIconData;
  readonly mask: string;
}
const CATEGORY_ICONS: Readonly<Record<VocabularyCategory, LucideIconData>> = {
  structure: LucideListTree.icon,
  correspondence: LucideMail.icon,
  editorial: LucideSquarePen.icon,
  entities: LucideUsers.icon,
  references: LucideLink.icon,
  language: LucideLanguages.icon,
  layout: LucidePanelsTopLeft.icon,
  images: LucideImage.icon,
};

export const VOCABULARY_CATEGORIES: readonly VocabularyCategoryDefinition[] = (
  Object.entries(CATEGORY_ICONS) as [VocabularyCategory, LucideIconData][]
).map(([id, icon]: [VocabularyCategory, LucideIconData]): VocabularyCategoryDefinition => ({ id, icon, mask: lucideMask(icon) }));
