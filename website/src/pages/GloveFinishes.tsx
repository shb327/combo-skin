import { useParams } from 'react-router-dom'
import { FinishGrid } from '@/components/FinishGrid'
import { Unknown } from '@/pages/NotFound'
import { gloveTypes } from '@/data/gloves'

export function GloveFinishes() {
  const { gloveId } = useParams<{ gloveId: string }>()
  const glove = gloveTypes.find((g) => g.id === gloveId)

  if (!glove) {
    return <Unknown text="Glove not found" />
  }

  return (
    <FinishGrid
      kind="gloves"
      type={glove}
      subtitle="Pick a finish to find matching knife combinations"
    />
  )
}
