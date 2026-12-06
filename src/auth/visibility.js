// Which records someone can see, on top of which modules they can open.
// "Own" access (someone seeing only their own quotations) is worked out here
// so every list, link and dashboard uses the same rule.

// Without "see every client", someone sees the clients of the quotations
// they prepared.
export function canSeeClient(data, auth, client) {
  if (!auth.can('clients.view')) return false
  if (auth.can('clients.all')) return true
  const me = auth.user?.id
  return data.quotations.some((q) => q.clientId === client.id && q.preparedById === me)
}

export function visibleClients(data, auth) {
  return data.clients.filter((c) => canSeeClient(data, auth, c))
}

// Without "see every quotation", someone sees the quotes they prepared.
export function canSeeQuote(data, auth, quote) {
  if (!auth.can('quotes.view')) return false
  if (auth.can('quotes.all')) return true
  return quote.preparedById === auth.user?.id
}

export function visibleQuotes(data, auth) {
  return data.quotations.filter((q) => canSeeQuote(data, auth, q))
}
