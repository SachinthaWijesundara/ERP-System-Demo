import { useState } from 'react'
import { useOnChange } from '../utils/useOnChange.js'
import PageHeader from '../components/PageHeader.jsx'
import InvoiceList from '../invoices/InvoiceList.jsx'
import InvoiceDetail from '../invoices/InvoiceDetail.jsx'

// Every invoice and payment. Invoices for quoted work are raised in the job's
// Payment tab, the one place for them; POS invoices come from the counter.
export default function Invoices({ query, branch, openId, onOpenRecord }) {
  // `openId` opens one invoice straight away, e.g. when clicked on a client page.
  const [view, setView] = useState(openId ? { mode: 'detail', id: openId } : { mode: 'list' })

  // Typing in the search bar or switching branch always brings the list back.
  useOnChange([query, branch], () => setView({ mode: 'list' }))

  if (view.mode === 'detail') {
    return <InvoiceDetail invoiceId={view.id} onBack={() => setView({ mode: 'list' })} onOpenRecord={onOpenRecord} />
  }

  return (
    <>
      <PageHeader title="Invoices and payments" subtitle="Every bill sent and every rupee received" />
      <InvoiceList query={query} branch={branch} onOpen={(id) => setView({ mode: 'detail', id })} />
    </>
  )
}
