// Who can see and do what. Access works at three levels, as in the studio's
// "who can see and do what" guide:
//   menu   - whether a module appears in someone's sidebar at all
//   action - which buttons they get inside it (create, edit, approve…)
//   data   - which figures and rows they can see (cost prices, profit, only
//            their own quotations…)
//
// Permissions belong to a role (Sales / front desk, Designer…), not to a
// person. The admin changes them in User settings; everyone with that role
// then gets the same version of the system. The Admin role always has
// everything and can't be changed, and only the admin can open User settings.

// Every permission, grouped by module. `kind` is the level it works at;
// `limit` permissions hold a number instead of on/off.
export const PERMISSION_GROUPS = [
  {
    module: 'general',
    label: 'General',
    items: [{ key: 'branches.all', kind: 'data', label: 'See both branches (off: only their own branch)' }],
  },
  {
    module: 'dashboard',
    label: 'Dashboard',
    items: [
      { key: 'dashboard.view', kind: 'menu', label: 'Open the dashboard' },
      { key: 'dashboard.sales', kind: 'data', label: 'Sales: counter sales, quotes waiting for a reply, payments to chase' },
      { key: 'dashboard.money', kind: 'data', label: 'Money: revenue by month, outstanding and overdue' },
      { key: 'dashboard.stock', kind: 'data', label: 'Stock: low-stock items' },
    ],
  },
  {
    module: 'jobs',
    label: 'Jobs',
    items: [
      { key: 'jobs.view', kind: 'menu', label: 'Open Jobs' },
      { key: 'jobs.all', kind: 'data', label: 'See every job (off: only jobs they’re on: started it, on a site visit, made the quote or on the installation team)' },
      { key: 'jobs.create', kind: 'action', label: 'Start new jobs and enquiries' },
      { key: 'jobs.book', kind: 'action', label: 'Book site visits (date, time and team)' },
      { key: 'jobs.visits', kind: 'action', label: 'Do site visits: mark done, add rooms, photos, brief, problems, notes, client signature' },
      { key: 'jobs.design', kind: 'action', label: 'Design and materials: add design files and plan materials' },
      { key: 'jobs.lost', kind: 'action', label: 'Mark jobs lost and reopen them' },
      { key: 'jobs.materials', kind: 'action', label: 'Order and receive custom-made materials (adding materials to the quote also needs Edit quotations)' },
      { key: 'jobs.installation', kind: 'action', label: 'Installation: team and dates, notes, photos, mark finished' },
      { key: 'jobs.handover', kind: 'action', label: 'Handover: checklist, photos and the client’s sign-off' },
    ],
  },
  {
    module: 'clients',
    label: 'Clients',
    items: [
      { key: 'clients.view', kind: 'menu', label: 'Open Clients' },
      { key: 'clients.all', kind: 'data', label: 'See every client (off: only clients of their own quotations)' },
      { key: 'clients.create', kind: 'action', label: 'Add new clients and leads' },
      { key: 'clients.edit', kind: 'action', label: 'Edit client details' },
      { key: 'clients.delete', kind: 'action', label: 'Delete clients that have no quotes or sales' },
      { key: 'clients.balances', kind: 'data', label: 'See balances and payment history' },
    ],
  },
  {
    module: 'quotations',
    label: 'Quotations',
    items: [
      { key: 'quotes.view', kind: 'menu', label: 'Open Quotations' },
      { key: 'quotes.all', kind: 'data', label: 'See every quotation (off: only their own)' },
      { key: 'quotes.create', kind: 'action', label: 'Make quotations from a job' },
      { key: 'quotes.edit', kind: 'action', label: 'Edit quotations' },
      { key: 'quotes.prices', kind: 'action', label: 'Set prices and discounts (off: prices come from Inventory)' },
      { key: 'quotes.send', kind: 'action', label: 'Send to the client and mark approved or rejected' },
      { key: 'quotes.costs', kind: 'data', label: 'See cost price and margin per line, and enter job costs in Work' },
      { key: 'quotes.delete', kind: 'action', label: 'Delete draft quotations' },
      { key: 'quotes.maxDiscount', kind: 'limit', label: 'Largest discount they can give (%)' },
    ],
  },
  {
    module: 'pos',
    label: 'POS',
    items: [
      { key: 'pos.view', kind: 'menu', label: 'Open POS' },
      { key: 'pos.sell', kind: 'action', label: 'Ring up sales and take payment' },
      { key: 'pos.discount', kind: 'action', label: 'Give line discounts at the counter' },
      { key: 'pos.prices', kind: 'action', label: 'Change selling prices at the counter' },
      { key: 'pos.void', kind: 'action', label: 'Void sales (stock goes back, invoice cancelled)' },
      { key: 'pos.cashup', kind: 'action', label: 'Close the day (cash-up)' },
    ],
  },
  {
    module: 'inventory',
    label: 'Inventory',
    items: [
      { key: 'inventory.view', kind: 'menu', label: 'Open Inventory' },
      { key: 'inventory.costs', kind: 'data', label: 'See cost prices and margins' },
      { key: 'inventory.value', kind: 'data', label: 'See total stock value' },
      { key: 'inventory.stock', kind: 'action', label: 'Record stock movements (receive, issue, adjust)' },
      { key: 'inventory.alerts', kind: 'action', label: 'Set low-stock alert levels' },
      { key: 'inventory.items', kind: 'action', label: 'Add products and edit product details' },
      { key: 'inventory.prices', kind: 'action', label: 'Set cost and selling prices' },
      { key: 'inventory.delete', kind: 'action', label: 'Delete products that have no history' },
    ],
  },
  {
    module: 'invoices',
    label: 'Invoices and payments',
    items: [
      { key: 'invoices.view', kind: 'menu', label: 'Open Invoices and payments' },
      { key: 'invoices.raise', kind: 'action', label: 'Raise invoices and set advance amounts' },
      { key: 'invoices.payments', kind: 'action', label: 'Record payments and print receipts' },
      { key: 'invoices.cancel', kind: 'action', label: 'Cancel unpaid invoices' },
      { key: 'invoices.totals', kind: 'data', label: 'See money totals (outstanding, overdue, received)' },
    ],
  },
  {
    module: 'staff',
    label: 'Staff',
    items: [
      { key: 'staff.view', kind: 'menu', label: 'Open the Staff list' },
      { key: 'staff.contact', kind: 'data', label: 'See colleagues’ phone numbers and email' },
    ],
  },
  {
    module: 'reports',
    label: 'Reports',
    items: [
      { key: 'reports.view', kind: 'menu', label: 'Open Reports' },
      { key: 'reports.sales', kind: 'data', label: 'Sales report: counter sales, quotation invoices, money received' },
      { key: 'reports.costing', kind: 'data', label: 'Project costing report: what each job has cost' },
      { key: 'reports.profit', kind: 'data', label: 'Project profit report: income against cost per job' },
      { key: 'reports.debtors', kind: 'data', label: 'Debtor balances: what clients owe, by age' },
      { key: 'reports.creditors', kind: 'data', label: 'Creditor balances: what the studio owes suppliers' },
      { key: 'reports.download', kind: 'action', label: 'Download reports (Excel CSV and PDF)' },
    ],
  },
]

export const PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key))

// Reports are the admin's alone unless the admin turns them on for a role.
export const REPORT_KEYS = PERMISSION_GROUPS.find((g) => g.module === 'reports').items.map((i) => i.key)

// The sidebar module each permission group opens, for the menu level.
export const MODULE_VIEW_KEY = {
  dashboard: 'dashboard.view',
  jobs: 'jobs.view',
  clients: 'clients.view',
  quotations: 'quotes.view',
  pos: 'pos.view',
  inventory: 'inventory.view',
  invoices: 'invoices.view',
  staff: 'staff.view',
  reports: 'reports.view',
}

const on = (...keys) => Object.fromEntries(keys.map((k) => [k, true]))

// Everything on, and no discount limit.
const EVERYTHING = { ...on(...PERMISSION_KEYS), 'quotes.maxDiscount': 100 }

// The suggested defaults from the studio's access guide. The admin can
// change any of these in User settings.
export const DEFAULT_ROLES = [
  {
    id: 'admin',
    label: 'Admin / owner',
    about: 'Runs the business. Sees money, profit and staff settings.',
    locked: true,
    canLogin: true,
    permissions: EVERYTHING,
  },
  {
    id: 'manager',
    label: 'Manager',
    about: 'Runs the branches day to day. Everything except User settings and Reports.',
    canLogin: true,
    permissions: { ...EVERYTHING, ...Object.fromEntries(REPORT_KEYS.map((k) => [k, false])) },
  },
  {
    id: 'sales',
    label: 'Sales / front desk',
    about: 'Talks to customers, makes quotes, runs the counter, takes payments.',
    canLogin: true,
    permissions: {
      ...on(
        'dashboard.view',
        'dashboard.sales',
        'jobs.view',
        'jobs.all',
        'jobs.create',
        'jobs.book',
        'jobs.lost',
        'clients.view',
        'clients.all',
        'clients.create',
        'clients.edit',
        'clients.balances',
        'quotes.view',
        'quotes.all',
        'quotes.create',
        'quotes.edit',
        'quotes.prices',
        'quotes.send',
        'pos.view',
        'pos.sell',
        'pos.discount',
        'pos.cashup',
        'inventory.view',
        'invoices.view',
        'invoices.raise',
        'invoices.payments',
        'invoices.cancel',
        'staff.view',
        'staff.contact',
      ),
      'quotes.maxDiscount': 5,
    },
  },
  {
    id: 'designer',
    label: 'Designer',
    about: 'Visits sites, measures and designs.',
    canLogin: true,
    permissions: {
      ...on(
        'dashboard.view',
        'dashboard.sales',
        'jobs.view',
        'jobs.create',
        'jobs.book',
        'jobs.visits',
        'jobs.design',
        'jobs.materials',
        'jobs.installation',
        'jobs.handover',
        'clients.view',
        'quotes.view',
        'quotes.create',
        'quotes.edit',
        'inventory.view',
        'staff.view',
        'staff.contact',
      ),
      'quotes.maxDiscount': 0,
    },
  },
  {
    id: 'storekeeper',
    label: 'Storekeeper',
    about: 'Receives stock and keeps counts right.',
    canLogin: true,
    permissions: {
      ...on(
        'dashboard.view',
        'dashboard.stock',
        'jobs.view',
        'jobs.materials',
        'inventory.view',
        'inventory.stock',
        'inventory.alerts',
        'staff.view',
      ),
      'quotes.maxDiscount': 0,
    },
  },
  {
    id: 'installer',
    label: 'Installer',
    about: 'Fits the work on site. No login.',
    canLogin: false,
    // Ready for when installers get a login: their own jobs' installation
    // and handover, nothing else.
    permissions: { ...on('jobs.view', 'jobs.installation', 'jobs.handover'), 'quotes.maxDiscount': 0 },
  },
]

// A role's value for one permission: true/false, or a number for limits.
export function roleAllows(role, key) {
  if (!role) return false
  if (role.locked) return EVERYTHING[key] ?? true
  return role.permissions?.[key] ?? false
}

// How a role's access to a module reads in one word, for the overview table
// in User settings: Full, Edit, View, Own or —.
export function moduleSummary(role, module) {
  const can = (k) => roleAllows(role, k) === true || (typeof roleAllows(role, k) === 'number' && roleAllows(role, k) > 0)
  if (role.locked) return 'Full'
  switch (module) {
    case 'dashboard': {
      if (!can('dashboard.view')) return '—'
      const parts = ['sales', 'money', 'stock'].filter((p) => can(`dashboard.${p}`))
      if (parts.length === 3) return 'Full'
      return parts.length ? parts.map((p) => p[0].toUpperCase() + p.slice(1)).join(', ') : 'Empty'
    }
    case 'jobs': {
      if (!can('jobs.view')) return '—'
      const does = ['create', 'book', 'visits', 'design', 'lost', 'materials', 'installation', 'handover'].filter((k) => can(`jobs.${k}`))
      if (!can('jobs.all')) return does.length ? 'Own, edit' : 'Own'
      return does.length === 8 ? 'Full' : does.length ? 'Edit' : 'View'
    }
    case 'clients':
      if (!can('clients.view')) return '—'
      if (!can('clients.all')) return 'Own'
      return can('clients.edit') || can('clients.create') ? (can('clients.delete') ? 'Full' : 'Edit') : 'View'
    case 'quotations':
      if (!can('quotes.view')) return '—'
      if (!can('quotes.all')) return can('quotes.edit') ? 'Own, drafts' : 'Own'
      return can('quotes.edit') ? (can('quotes.delete') ? 'Full' : 'Edit') : 'View'
    case 'pos':
      if (!can('pos.view')) return '—'
      if (can('pos.void') && can('pos.prices')) return 'Full'
      return can('pos.sell') ? 'Sell' : 'View'
    case 'inventory':
      if (!can('inventory.view')) return '—'
      if (can('inventory.prices') && can('inventory.items')) return 'Full'
      return can('inventory.stock') ? 'Edit stock' : 'View'
    case 'invoices':
      if (!can('invoices.view')) return '—'
      if (can('invoices.totals') && can('invoices.cancel')) return 'Full'
      return can('invoices.payments') || can('invoices.raise') ? 'Edit' : 'View'
    case 'staff':
      return can('staff.view') ? 'View' : '—'
    case 'reports': {
      if (!can('reports.view')) return '—'
      const shown = ['sales', 'costing', 'profit', 'debtors', 'creditors'].filter((r) => can(`reports.${r}`))
      if (shown.length === 5 && can('reports.download')) return 'Full'
      return shown.length ? `${shown.length} of 5${can('reports.download') ? ', download' : ''}` : 'Empty'
    }
    case 'settings':
      return '—'
    default:
      return '—'
  }
}

// Saved roles were set before some permissions existed. A permission a
// saved role has never had a value for takes the default role's value, so
// adding permissions doesn't switch things off for everyone.
export function withNewPermissions(savedRoles) {
  return savedRoles.map((role) => {
    const base = DEFAULT_ROLES.find((d) => d.id === role.id)
    if (!base || role.locked) return role
    const missing = PERMISSION_KEYS.filter((k) => !(k in (role.permissions ?? {})))
    if (!missing.length) return role
    return { ...role, permissions: { ...role.permissions, ...Object.fromEntries(missing.map((k) => [k, base.permissions[k] ?? false])) } }
  })
}
