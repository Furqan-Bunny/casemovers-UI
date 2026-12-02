// Shared helpers for turning Monday.com column values into human display text.
//
// Monday "checkbox" columns return the literal text "v" when checked (and empty
// when unchecked), and store value JSON `{"checked":"true"}`. Raw, this shows up
// in the UI as "v", which is meaningless to users. These helpers convert checkbox
// columns to "Yes" / "No" consistently everywhere data comes from Monday.

interface ColumnValueLike {
  text?: string | null;
  value?: string | null;
}

// True if a Monday checkbox column value represents a checked box.
export function isCheckboxChecked(cv: ColumnValueLike | undefined | null): boolean {
  if (!cv) return false;
  if (cv.value && cv.value !== 'null') {
    try {
      const parsed = JSON.parse(cv.value);
      if (parsed?.checked === true || parsed?.checked === 'true') return true;
      // Explicit unchecked value present — not checked.
      if (parsed?.checked === false || parsed?.checked === 'false') return false;
    } catch {
      /* fall through to text check */
    }
  }
  // Monday returns the checkmark text "v" for a checked box.
  return cv.text === 'v' || cv.text === 'V';
}

// Display label for a checkbox column: "Yes" when checked, "No" otherwise.
// Use ONLY when the column is known to be of type "checkbox".
export function formatCheckbox(cv: ColumnValueLike | undefined | null): 'Yes' | 'No' {
  return isCheckboxChecked(cv) ? 'Yes' : 'No';
}

// Convenience: find a checkbox column value on a Monday item and format it.
export function formatCheckboxOnItem(item: any, columnId: string): 'Yes' | 'No' {
  const cv = item?.column_values?.find((c: any) => c.id === columnId);
  return formatCheckbox(cv);
}
