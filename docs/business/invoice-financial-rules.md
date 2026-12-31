# Invoice Financial Rules

## Precision & Rounding Policy

| Category | Precision / Scale | Rounding |
| --- | --- | --- |
| Monetary fields (`subtotal`, `discountTotal`, `taxableAmount`, `taxTotal`, `totalAmount`, `amountPaid`, `balanceDue`, `lineTotal`) | `Decimal(18, 4)` | `ROUND_HALF_UP` (scale 4) |
| Quantity (`quantity`) | `Decimal(18, 4)` | `ROUND_HALF_UP` (scale 4) |
| Tax rate (`taxRate`) | `Decimal(9, 4)` | `ROUND_HALF_UP` (scale 4) |
| Currency display scale (`getCurrencyDisplayScale`) | `0` (`JPY`, `KRW`, `VND`), `3` (`KWD`, `BHD`, `OMR`, etc.), `2` (default) | Presentation layer |

- **No Floating-Point Arithmetic**: All calculations use `Prisma.Decimal`.
- **Historical Integrity**: Issued invoices never recalculate from mutable customer or tax records; all computed values are persisted as snapshots.
