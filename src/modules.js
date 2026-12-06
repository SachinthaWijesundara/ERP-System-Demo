import {
  LayoutDashboard,
  ChartPie,
  FolderKanban,
  UsersRound,
  ScrollText,
  Store,
  Boxes,
  Wallet,
  Contact,
  UserCog,
} from 'lucide-react'

// Sidebar sections, top to bottom. The section with `pinned: true` sits at the foot.
export const sections = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'reports', label: 'Reports', icon: ChartPie },
    ],
  },
  {
    label: 'Sales',
    items: [
      { id: 'jobs', label: 'Jobs', icon: FolderKanban },
      { id: 'clients', label: 'Clients', icon: UsersRound },
      { id: 'quotations', label: 'Quotations', icon: ScrollText },
      { id: 'pos', label: 'POS', icon: Store },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'inventory', label: 'Inventory', icon: Boxes },
      { id: 'invoices', label: 'Invoices & payments', icon: Wallet },
    ],
  },
  {
    label: 'Team',
    items: [{ id: 'staff', label: 'Staff', icon: Contact }],
  },
  {
    label: 'Admin',
    pinned: true,
    items: [{ id: 'settings', label: 'User settings', icon: UserCog }],
  },
]

export const modules = sections.flatMap((s) => s.items)

export const branches = ['Matara', 'Nugegoda']

// Branch switcher option that shows records from every branch.
export const ALL_BRANCHES = 'All branches'
