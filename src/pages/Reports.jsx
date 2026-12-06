import { useState } from 'react'
import { Download, FileSpreadsheet, Info, Lock } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import { useData } from '../data/DataContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { todayIso } from '../utils/format.js'
import { ALL_BRANCHES } from '../modules.js'
import { REPORTS, PERIODS, periodRange } from '../reports/reportData.js'
import { formatCell, downloadCsv, downloadPdf } from '../reports/reportExport.js'

const numeric = (type) => type === 'money' || type === 'number' || type === 'percent'

function ReportTable({ section }) {
  const { columns, rows, total } = section
  return (
    <section className="card report-section">
      <header className="card-head report-section-head">
        <div>
          <h2>{section.title}</h2>
          {section.intro && <div className="cell-sub">{section.intro}</div>}
        </div>
        <span className="card-count">{rows.length} {rows.length === 1 ? 'row' : 'rows'}</span>
      </header>
      {rows.length === 0 ? (
        <p className="card-empty report-empty">{section.empty}</p>
      ) : (
        <div className="table-wrap report-table-wrap">
          <table className="table table-static table-compact report-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.label} className={numeric(c.type) ? 'num' : ''}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {row.map((v, i) => (
                    <td key={i} className={numeric(columns[i].type) ? 'num' : i === 0 ? 'cell-main' : ''}>
                      {formatCell(v, columns[i].type)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {total && (
              <tfoot>
                <tr>
                  {total.map((v, i) => (
                    <td key={i} className={numeric(columns[i].type) ? 'num' : ''}>
                      {formatCell(v, columns[i].type)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  )
}

// Admin reports. Each report is its own switch in User settings (Reports
// group); only the admin has them until the admin turns them on for a role.
// Every figure follows the period picked here and the branch picked in the
// sidebar, and each report says in plain words how it is worked out.
export default function Reports({ branch }) {
  const data = useData()
  const auth = useAuth()
  const available = REPORTS.filter((r) => auth.can(r.key))
  const [tab, setTab] = useState(available[0]?.id)
  const [periodKey, setPeriodKey] = useState('this-year')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [status, setStatus] = useState('')
  const canDownload = auth.can('reports.download')

  if (!available.length) {
    return (
      <>
        <PageHeader title="Reports" />
        <div className="no-access">
          <Lock size={20} strokeWidth={1.5} />
          <p>Your role can open Reports but no report is turned on for it. The admin can turn reports on in User settings.</p>
        </div>
      </>
    )
  }

  const today = todayIso()
  const period = periodRange(periodKey, today, custom)
  const def = available.find((r) => r.id === tab) ?? available[0]
  const report = def.build(data, { auth, branch, period, today, userName: auth.user.name })

  async function download(kind) {
    setStatus('')
    try {
      if (kind === 'csv') downloadCsv(report)
      else await downloadPdf(report)
      setStatus(`${kind === 'csv' ? 'Excel (CSV)' : 'PDF'} file downloaded.`)
    } catch (e) {
      setStatus(`The download didn’t work: ${e.message}`)
    }
  }

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Sales, what’s owed both ways, and project costing and profit from jobs. Only the admin sees these unless they’re turned on for a role in User settings."
      />

      <div className="report-filters">
        <label className="field report-period">
          <span className="field-label">Period</span>
          <select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {periodKey === 'custom' && (
          <>
            <label className="field">
              <span className="field-label">From</span>
              <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">To</span>
              <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            </label>
          </>
        )}
        <div className="report-filter-note">
          <span className="field-label">Branch</span>
          <span>
            {branch === ALL_BRANCHES ? 'Both branches' : branch}
            <span className="cell-sub"> · change it in the sidebar</span>
          </span>
        </div>
      </div>

      <div className="page-tabs" role="tablist">
        {available.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={def.id === r.id}
            className={def.id === r.id ? 'is-active' : ''}
            onClick={() => {
              setTab(r.id)
              setStatus('')
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      <section className="report-head">
        <div>
          <h2>{report.title}</h2>
          <p>{report.about}</p>
          <p className="cell-sub">{report.scope}</p>
        </div>
        <div className="report-downloads">
          {canDownload ? (
            <>
              <button type="button" className="btn" onClick={() => download('csv')} disabled={report.placeholder}>
                <FileSpreadsheet size={14} strokeWidth={1.75} />
                Download for Excel (CSV)
              </button>
              <button type="button" className="btn" onClick={() => download('pdf')} disabled={report.placeholder}>
                <Download size={14} strokeWidth={1.75} />
                Download PDF
              </button>
            </>
          ) : (
            <span className="cell-sub">Your role can’t download reports.</span>
          )}
          {status && <span className={status.startsWith('The download') ? 'field-error' : 'diff-ok'}>{status}</span>}
          {canDownload && report.placeholder && <span className="cell-sub">Nothing to download yet.</span>}
        </div>
      </section>

      <section className="report-notes">
        <h3>
          <Info size={15} strokeWidth={1.75} />
          How these figures are worked out
        </h3>
        <ul>
          {report.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      {report.tiles.length > 0 && (
        <section className="dash-tiles report-tiles">
          {report.tiles.map((t) => (
            <div key={t.label} className="stat-tile">
              <div className="stat-label">{t.label}</div>
              <div className="stat-figure">{formatCell(t.value, t.type)}</div>
              {t.note && <div className="cell-sub">{t.note}</div>}
            </div>
          ))}
        </section>
      )}

      {report.sections.map((s) => (
        <ReportTable key={s.title} section={s} />
      ))}
    </>
  )
}
