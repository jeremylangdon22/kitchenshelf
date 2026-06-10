import { Suspense } from 'react'
import { ChefDetailContent } from '../../_components/chef-detail-content'

export default function ChefDetailPage() {
  return (
    <Suspense>
      <ChefDetailContent />
    </Suspense>
  )
}
