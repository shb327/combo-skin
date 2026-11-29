import { useParams } from 'react-router-dom'
import { FinishGrid } from '@/components/FinishGrid'
import { Unknown } from '@/pages/NotFound'
import { knifeTypes } from '@/data/knives'

export function KnifeFinishes() {
  const { knifeId } = useParams<{ knifeId: string }>()
  const knife = knifeTypes.find((k) => k.id === knifeId)

  if (!knife) {
    return <Unknown text="Knife not found" />
  }

  return (
    <FinishGrid
      kind="knives"
      type={knife}
      subtitle="Pick a finish to find matching glove combinations"
    />
  )
}
