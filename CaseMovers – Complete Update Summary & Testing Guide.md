# CaseMovers – Complete Update Summary & Testing Guide

---

## 1. Branded Invitation Emails

**What changed:** Invitation emails are now branded with the practice's name (subject: *"[Practice] invited you on behalf of CaseMover"*), with a cleaner message and a reminder version. Applies to all invite types across Admin, Medical, and Company Admin.

**How to test:**
1. Log in as Admin / Medical / Company Admin and invite a user to an email you can check.
2. Confirm the subject shows the practice name and the login link works.
3. Trigger a resend/reminder → confirm the subject starts with *"Reminder:"*.

---

## 2. Custom "Other" Role for Company Users

**What changed:** Company Admins can select "Other" and type a custom role label when adding a user.

**How to test:**
1. Company Admin → Company Users → Add User → Role = **Other**.
2. Leave the custom field empty → confirm a validation error.
3. Enter a label, save → confirm the user shows that label in the list.

---

## 3. Contact / Company Directory Accuracy Fix

**What changed:** The portal reliably picks the practice's own directory board on Monday.com (no cross-workspace mix-ups).

**How to test:**
1. Open the invite user modal and check the users of Contact Directory. 
2. Confirm the contacts belong to this practice only.

---

## 4. Improved Loading Screen

**What changed:** Smoother animated loading with step-by-step progress; different messages for patient pages vs. dashboard.

**How to test:**
1. Refresh the dashboard → watch the animated steps.
2. Open a patient page → confirm patient-specific loading messages appear.

---

## 5. Column Filters on Boards

**What changed:** Per-column filter (funnel icon) on every board table.

**How to test:**
1. Open any board → click a column's funnel icon → check some values.
2. Confirm the table filters and the count updates; use "Select All" / "Clear" and the search box.

---

## 6. Patient Page Filter Fix

**What changed:** Filtering a patient's records no longer collapses the grouped view.

**How to test:**
1. Open a patient with records from multiple sources.
2. Apply a column filter → confirm the grouped layout stays intact.

---

## 7. File Upload & Delete

**What changed:** Admins choose which file columns a user can manage; users can add/delete files straight to Monday.com (nothing stored in our database). 25 MB limit and approved file types.

**How to test:**
1. Admin → Custom Dashboards → allow a file column under **File Upload Columns**, save.
2. As that user, open a patient → **+ Add file** on the allowed column → upload a PDF/image.
3. Confirm it appears in the portal and on the Monday board; delete it via the trash icon.
4. Confirm disallowed columns show no Add/Delete option; oversized/invalid files are rejected.

---

## 8. Inline Editing on Patient Pages

**What changed:** Editable fields can be edited directly on the patient page (hover → pencil), plus a per-row **Edit** button/popup for multiple fields. Changes sync to Monday instantly.

**How to test:**
1. Admin marks columns as Editable for a board.
2. As that user, open a patient → hover an editable cell → pencil → change → confirm it saves.
3. Use the row's **Edit** button to change several fields at once.
4. Confirm read-only fields can't be edited.

---

## 9. Checkbox Fields Show Yes / No

**What changed:** Checkbox fields show **Yes / No** everywhere (instead of "v"), and edit via a Yes/No selector.

**How to test:**
1. Open a board/patient page with a checkbox column (e.g., Patient Seen).
2. Confirm it shows Yes/No, and editing uses a Yes/No dropdown.
3. Save and confirm the checkbox updates correctly on Monday.

---

## 10. File Field Editing Fix

**What changed:** File columns are no longer shown as editable text fields in edit screens — files are managed only via Add / Delete controls.

**How to test:**
1. Open the Edit popup for a row with a file column.
2. Confirm the file column does **not** appear as a text/URL input.

---

## 11. Clearer Activity Log

**What changed:** Activity log entries are now readable — edits show the item/patient name, column name, and new value (instead of internal IDs); file actions show the file name, column, and item. **Performed By** shows the correct user.

**How to test:**
1. Edit an editable field on any patient/board.
2. Admin → **Activity Logs** → confirm the entry reads clearly (patient, column, value — no raw IDs).
3. Add/Delete a file → confirm the log shows the file name, column, and item, with the correct user.

---

## 12. File Actions Logged to Monday

**What changed:** When a file is added or removed from the portal, an update is also posted on the Monday item's Updates feed (e.g. *"File 'Record.pdf' removed from 'Record' by [user]"*), so anyone working in Monday can see who changed it and when.

**How to test:**
1. Add a file from the portal → open that item in Monday → **Updates** tab → confirm a "File added" note with the user.
2. Delete the file → confirm a "File removed" note appears.

---
