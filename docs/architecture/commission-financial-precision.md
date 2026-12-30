# Commission Financial Precision & Rounding

- **Numeric Library:** `Prisma.Decimal` (`decimal.js` bundled in `@prisma/client`). Native JavaScript `Number` is never used for monetary arithmetic.
- **Database Storage:**
  - `baseAmount`, `commissionAmount`, `paidAmount`, `minimumAmount`, `maximumAmount`, `commissionValue`: `NUMERIC(18,4)` (`@db.Decimal(18,4)`).
  - `commissionRate`: `NUMERIC(9,4)` (`@db.Decimal(9,4)`).
- **Rounding Stage & Mode:**
  - Intermediate calculations (`baseAmount * rate / 100`) retain full `Decimal` precision.
  - Floor (`minimumAmount`) and cap (`maximumAmount`) bounds are applied before rounding.
  - Final `commissionAmount` is rounded to **2 decimal places** using `ROUND_HALF_UP` (`Decimal.ROUND_HALF_UP`) and stored as `Decimal(18,4)`.
- **Supported Currencies:** `INR`, `USD`, `EUR`, `GBP` (validated via `validateCurrency`).
