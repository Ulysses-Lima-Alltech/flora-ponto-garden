export const formatBrazilianDate = (value: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const formatPrice = (value: number) => brl.format(value)

// Unidade so aparece quando nao e a unidade padrao (ex.: R$ 12,90 / KG).
export const formatUnitPrice = (value: number, unit?: string) =>
  unit && unit.toUpperCase() !== 'UN' ? `${brl.format(value)} / ${unit.toUpperCase()}` : brl.format(value)
