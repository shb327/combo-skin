import { createSubmission } from '@/forms/submission'
import type { Pick } from '@/viewer/pair'

export interface ComboDraft {
  gloves: Pick | null
  knife: Pick | null
  /** What makes the pair work or, for a pair the site has, why to submit it anyway. */
  description: string
  contact: string
  /** The hidden field. */
  topic: string
}

/** The visit's combo. */
export const comboSubmission = createSubmission<ComboDraft>(
  { gloves: null, knife: null, description: '', contact: '', topic: '' },
  ({ gloves, knife, description, contact }) => !gloves && !knife && !description.trim() && !contact.trim(),
)

/** What the form sends to the inbox Worker, besides the id. Nothing about the browser. */
export const comboBody = ({ gloves, knife, description, contact, topic }: ComboDraft) => ({
  gloves,
  knife,
  description: description.trim(),
  contact: contact.trim(),
  topic,
})
