const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatBRL = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'R$\u00A00,00';
  }
  // Intl.NumberFormat pt-BR outputs "R$ 1.234,56" with a regular or NBSP space;
  // enforce non-breaking space between R$ and digits so the symbol never breaks onto its own line.
  return brlFormatter.format(value).replace(/\s+/g, '\u00A0');
};
