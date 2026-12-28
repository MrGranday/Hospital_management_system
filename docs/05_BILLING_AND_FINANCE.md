# Billing and finance

## Bills
- Created automatically by appointment, pharmacy, lab and IPD. Staff never retype amounts.
- Categories: Appointment, Pharmacy (patient), Pharmacy Sale (walk-in), Lab (patient), Lab (walk-in), Bed/Stay, Other.
- Status: unpaid, partial, paid, cancelled.
- Currency AFN by default. Use integer or decimal types, never floating point.
- Prices are copied onto the bill line, so later price changes do not alter old bills.
- Discounts and refunds need hospital admin approval and a reason.
- Cancelling an order cancels its unpaid bill. A paid bill needs a refund.
- A partly filled prescription bills only what the patient takes.

## Cashier screen
Search by name, phone, Patient ID or bill number. Show all open bills, select, enter amount received, print receipt.

## Finance report (date range)
- Money in: appointments, pharmacy patients, pharmacy walk-in, lab patients, lab walk-in, stay/IPD.
- Money out: expenses, medicine purchases, refunds.
- Net, outstanding balances, collection per cashier.
Income means money actually received, not money billed. No accounting ledger, payroll or insurance.
