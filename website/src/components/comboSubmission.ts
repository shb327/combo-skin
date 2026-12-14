import { createSubmission } from '@/forms/submission'
import type { Pick } from '@/viewer/pair'

export interface ComboDraft {
  gloves: Pick | null
  knife: Pick | null
  /** What makes the pair work or, for a pair the site has, why to submit it anyway. */
  description: string
  contact: string
}

/** The visit's combo. */
export const comboSubmission = createSubmission<ComboDraft>(
  { gloves: null, knife: null, description: '', contact: '' },
  ({ gloves, knife, description, contact }) => !gloves && !knife && !description.trim() && !contact.trim(),
)

/** Where the form will send a combo. Not connected yet (spec 038, R33): nothing leaves the page,
 * which is why the form opens only on the dev server (`TalkSection.tsx`). */
export const deliverCombo = async () => {}
