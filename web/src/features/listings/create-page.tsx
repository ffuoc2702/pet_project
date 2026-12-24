import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '@/components/page-header'
import { api, unwrap } from '@/lib/api'
import { ListingForm } from './listing-form'
import { bodyOf, newListing } from './listing-values'

export function CreateListingPage() {
  const queries = useQueryClient()
  const navigate = useNavigate()
  const [initial] = useState(newListing)
  return (
    <div className="gutter">
      <title>Tạo kèo · Matching Sports</title>
      <PageHeader title="Tạo kèo" />
      <ListingForm
        initial={initial}
        draftKey="new"
        submitLabel="Đăng kèo"
        onSubmit={async (values) => {
          const body = { ...bodyOf(values), formatCode: values.formatCode }
          const { id } = await unwrap(api.POST('/api/listings', { body }))
          toast.success('Đã đăng kèo.')
          void queries.invalidateQueries({ queryKey: ['listings'] })
          navigate(`/listings/${id}`)
        }}
      />
    </div>
  )
}
