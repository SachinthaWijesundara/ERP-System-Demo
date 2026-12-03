// Formatting and downloads for reports. The page, the CSV and the PDF all
// read the same report object (see reportData.js), so they always agree.

import { formatDate, formatMoney } from '../utils/format.js'

// How a value shows on the page and in the PDF.
export function formatCell(value, type) {
  if (value === null || value === undefined || value === '') return type === 'text' ? '' : '—'
  if (type === 'money') return formatMoney(value)
  if (type === 'number') return Number(value).toLocaleString('en-LK')
  if (type === 'percent') return `${value}%`
  if (type === 'date') return formatDate(value)
  return String(value)
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export function reportFileName(report, extension) {
  return `${slug(report.title)}-${report.fileTag}.${extension}`
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// --- CSV (opens in Excel) ---------------------------------------------------------

// Money and numbers go out as plain numbers so Excel can add them up; money
// columns say "(LKR)" in their heading.
function csvValue(value, type) {
  if (value === null || value === undefined) return ''
  if (type === 'money' || type === 'number' || type === 'percent') return String(value)
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const csvHeading = (c) => (c.type === 'money' ? `${c.label} (LKR)` : c.type === 'percent' ? `${c.label} (%)` : c.label)

export function buildCsv(report) {
  const lines = [csvValue(report.title, 'text'), csvValue(report.scope, 'text'), '']
  if (report.tiles.length) {
    lines.push('Summary')
    report.tiles.forEach((t) => lines.push([csvValue(t.label, 'text'), csvValue(t.value, t.type), csvValue(t.note, 'text')].join(',')))
    lines.push('')
  }
  report.sections.forEach((s) => {
    lines.push(csvValue(s.title, 'text'))
    lines.push(s.columns.map((c) => csvValue(csvHeading(c), 'text')).join(','))
    s.rows.forEach((row) => lines.push(row.map((v, i) => csvValue(v, s.columns[i].type)).join(',')))
    if (s.total && s.rows.length) lines.push(s.total.map((v, i) => csvValue(v, s.columns[i].type)).join(','))
    if (!s.rows.length) lines.push(csvValue(s.empty, 'text'))
    lines.push('')
  })
  lines.push('How these figures are worked out')
  report.notes.forEach((n) => lines.push(csvValue(n, 'text')))
  return lines.join('\r\n')
}

export function downloadCsv(report) {
  // The byte-order mark tells Excel the file is UTF-8 (for "–", "÷" and so on).
  saveBlob(new Blob(['﻿', buildCsv(report)], { type: 'text/csv;charset=utf-8' }), reportFileName(report, 'csv'))
}

// --- PDF ------------------------------------------------------------------------

// jsPDF's built-in font has no "–", "÷" or curly quotes, so they are swapped
// for plain characters.
const plain = (text) =>
  String(text).replace(/[–—]/g, '-').replace(/÷/g, '/').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/−/g, '-')

const INK = [31, 29, 26]
const MUTED = [125, 119, 110]

// The PDF library is large, so it only loads when a PDF is asked for.
export async function downloadPdf(report) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const M = 12
  const width = doc.internal.pageSize.getWidth()
  let y = M + 4

  doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...MUTED)
  doc.text('IMMENSE HOME', M, y)
  y += 7
  doc.setFontSize(16).setTextColor(...INK)
  doc.text(plain(report.title), M, y)
  y += 6
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...MUTED)
  doc.text(plain(report.scope), M, y)
  y += 6

  if (report.tiles.length) {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [report.tiles.map((t) => plain(t.label))],
      body: [report.tiles.map((t) => plain(formatCell(t.value, t.type))), report.tiles.map((t) => plain(t.note ?? ''))],
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: 1.5, textColor: INK },
      headStyles: { textColor: MUTED, fontStyle: 'normal' },
      bodyStyles: { fontStyle: 'bold' },
      didParseCell: (cell) => {
        if (cell.section === 'body' && cell.row.index === 1) {
          cell.cell.styles.fontStyle = 'normal'
          cell.cell.styles.textColor = MUTED
          cell.cell.styles.fontSize = 8
        }
      },
    })
    y = doc.lastAutoTable.finalY + 6
  }

  report.sections.forEach((s) => {
    if (y > doc.internal.pageSize.getHeight() - 30) {
      doc.addPage()
      y = M + 4
    }
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...INK)
    doc.text(plain(s.title), M, y)
    y += 2
    const align = s.columns.map((c) => (c.type === 'text' || c.type === 'date' ? 'left' : 'right'))
    const body = s.rows.length ? s.rows.map((row) => row.map((v, i) => plain(formatCell(v, s.columns[i].type)))) : [[plain(s.empty)]]
    autoTable(doc, {
      startY: y + 1,
      margin: { left: M, right: M },
      head: [s.columns.map((c) => plain(c.label))],
      body,
      foot: s.total && s.rows.length ? [s.total.map((v, i) => plain(formatCell(v, s.columns[i].type)))] : undefined,
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 1.4, textColor: INK, overflow: 'linebreak' },
      headStyles: { fillColor: [244, 239, 232], textColor: INK, fontStyle: 'bold' },
      footStyles: { fillColor: [251, 250, 248], textColor: INK, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [251, 250, 248] },
      didParseCell: (cell) => {
        if (s.rows.length) cell.cell.styles.halign = align[cell.column.index] ?? 'left'
      },
    })
    y = doc.lastAutoTable.finalY + 7
  })

  if (y > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage()
    y = M + 4
  }
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...INK)
  doc.text('How these figures are worked out', M, y)
  y += 5
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...MUTED)
  report.notes.forEach((n) => {
    const lines = doc.splitTextToSize(`- ${plain(n)}`, width - M * 2)
    if (y + lines.length * 4 > doc.internal.pageSize.getHeight() - M) {
      doc.addPage()
      y = M + 4
    }
    doc.text(lines, M, y)
    y += lines.length * 4 + 1
  })

  doc.save(reportFileName(report, 'pdf'))
}
