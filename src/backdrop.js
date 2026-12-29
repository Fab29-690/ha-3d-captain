// Closing a dialog by tapping beside it (1.18, like NeonPlan 3.5.2): only when the press also began beside it.
// Marking text in a field and letting go outside the dialog no longer closes it.
export function backdrop(onClose) {
  return {
    onPointerDown: (e) => { e.currentTarget.__fromBackdrop = e.target === e.currentTarget; },
    onClick: (e) => { if (e.target === e.currentTarget && e.currentTarget.__fromBackdrop) onClose(e); },
  };
}
