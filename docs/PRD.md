# CashFlow: product requirements

Last updated: 25 December 2026

## The problem

Laborers buy materials and pay for things on site, then wait to be paid back. The proof is a paper bill or a photo in a chat, so bills get lost, paid twice, or argued about weeks later.

CashFlow gives every bill one path: the laborer photographs it, their contractor checks it, and the company head approves it. Everyone can see where a bill is, and nobody can quietly change it afterwards.

## Who uses it

| Role | What they need |
|---|---|
| **Laborer** | Submit a bill from a phone in under a minute, then see whether it was approved |
| **Contractor** | Review bills from their own laborers, and only theirs |
| **Admin** (company head) | Give final approval, manage accounts, and see company-wide spending |

Assume a laborer has a cheap Android phone, a weak connection, and little patience for forms.

## Release plan

| Stage | What it delivers | Status |
|---|---|---|
| **1. Working core** | Accounts, bill upload, two-step approval, balances, Supabase storage, phone screens | Built, being tested. Not online yet. |
| **2. Safer money handling** | Recording payments and a wrong-password limit are built. Bill cancellation and an audit log screen are not. | Started |
| **3. Easier daily use** | Hindi and Marathi for laborers and contractors are built. In-app notifications are not. | Started |

Not planned for now: a Flutter app, reading amounts from photos, WhatsApp messages, offline mode, GPS checks, and support for several companies.

## Stage 1 requirements

### Accounts

- Only the admin can create accounts, on their own **Add user** screen. There is no public sign-up.
- IDs are assigned automatically: `ADM0001`, `CTR0001`, `LAB0001`.
- Each laborer belongs to one contractor.
- The admin sets a temporary password. The user must replace it with their own at first sign-in, and again after a reset.
- Anyone can change their own password later. Doing so signs out their other devices.
- Passwords are at least 8 characters and stored only as hashes.
- People stay signed in for 90 days after their last visit, unless they sign out. Signing out does so on all their devices.
- An admin who forgets their password resets it with a command on the computer that runs the project.
- Accounts are deactivated, never deleted. A deactivated user is signed out at once and can be reactivated.
- A contractor can't be deactivated while they have active laborers or bills waiting for review.
- Resetting a password signs that user out everywhere.
- Ten wrong passwords in a row block a username for 15 minutes. A password reset lifts the block. People already signed in aren't affected.

### Submitting a bill

- A photo and an amount are required. A note is optional.
- The phone shrinks the photo before upload, and the laborer sees a preview first.
- The server sets the bill number and time. It never trusts the phone's clock.
- If the connection drops, sending the same bill again never creates a second one.
- After submission, the photo, amount and note can't be edited.

### Approval

| Step | Who acts | Approved | Rejected |
|---|---|---|---|
| 1 | Contractor | `pending_admin` | `rejected_contractor` |
| 2 | Admin | `approved` | `rejected_admin` |

- New bills start as `pending_contractor`.
- A rejection needs one of these reasons: Wrong Amount, Blurry Bill, Duplicate Bill, Invalid Expense, Other.
- Final approval creates one transaction and adds the amount to the laborer's balance. Both happen together or not at all.
- A bill can be paid only once, even if two people press Approve at the same moment.
- The laborer sees the reason for a rejection.
- A rejected bill stays rejected. **Send again** starts a new one with the same note.
- The admin's final approval deletes the bill's photo for good, after a confirmation. The amount, note, names and dates stay. Photos of waiting and rejected bills are kept.

### Payments

- Only the admin records payments. The app keeps the record; it doesn't move money.
- A payment lowers what the laborer is owed. It can't be more than that amount.
- Recording the same payment twice by accident is refused.
- The laborer and their contractor both see it under Transactions.
- A payment can't be changed or removed in the app.

### Languages

- Laborers and contractors can use English, Hindi or Marathi. Admin screens are in English.
- The app starts in the phone's language when it's one of the three, and remembers a different choice.

### Dashboards

| Role | Shows |
|---|---|
| Laborer | Balance; pending, approved and total bills |
| Contractor | Bills to review, approved today, rejected bills, active laborers |
| Admin | Bills to approve, today's and this month's spending, active contractors and laborers |

"Today" and "this month" use Indian time.

### Expense summary

- Only the admin can open it.
- Covers one month, or three months ending with a chosen month.
- Counts approved bills only, in the Indian month they were approved in.
- Shows the total, then spending by month, contractor and laborer, then every bill.
- Can be printed, saved as a PDF, or downloaded as a CSV file for Excel.

### Records and privacy

- Logins, account changes and every bill decision are written to the audit log.
- Bills, transactions and audit entries are never deleted by the app. Only photos are, at final approval.
- The database refuses changes to a sent bill's amount, owner, note or photo, and to a finished review. The server's key can't delete bills, or edit or delete transactions and audit entries.
- Photos are private. A link to one expires after 5 minutes.
- Laborers see their own bills, contractors see their team's, and the admin sees everything.

## Storage budget

The app has to fit in Supabase's free plan: 1 GB of files and a 500 MB database.

- Target photo size is 150 KB, with a hard limit of 1 MB. At the target size, 1 GB holds roughly 6,500 photos.
- Photos are deleted at final approval, so only waiting and rejected bills use space.
- Photos load only when someone opens them, which keeps monthly downloads low.
- Shrunk photos must stay readable. Check this with real bills before launch.
- Free projects pause after a week without activity.

## Design rules

- One main action per screen, with large buttons and text.
- Say what happened and what to do next. "Photo is too large" beats an error code.
- Use the camera first and keep typing to a minimum.
- No decoration that doesn't help someone finish a task.
- Soft greys and one muted blue. No pure white and no large blocks of strong colour.
- Light and dark mode. It follows the phone's setting until someone picks one.

## Ready to launch when

- A bill can go from upload to approval on a real phone, using the live site.
- Automated tests cover the approval steps, access rules and double approval.
- Amounts on 20 real bills can be read from the shrunk photos.
- There is a tested way to back up the database and photos.

## Open questions

1. **How is a wrongly recorded payment corrected?** There's no way to do it in the app yet.
2. **Who can cancel a submitted bill?** The original plan allowed cancellation on request but didn't say who approves it.
3. **Can a laborer change contractors?** There's no way to move them today.
